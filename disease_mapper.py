import json
import re
import chromadb
from chromadb.utils import embedding_functions
import ollama

chroma_client = chromadb.PersistentClient(path="./chroma_disease_db")
default_ef = embedding_functions.DefaultEmbeddingFunction()

collection = chroma_client.get_or_create_collection(
    name="standard_diseases",
    embedding_function=default_ef
)

if collection.count() == 0:
    standard_diseases = [
        {"id": "breast_cancer", "code": "breast_cancer", "color": "#FF4D4D", "ko_name": "유방암", "keywords": "유방암 가슴암 가슴에 혹 멍울 유선암 악성 종양"},
        {"id": "stomach_cancer", "code": "stomach_cancer", "color": "#4DA6FF", "ko_name": "위암", "keywords": "위암 위쪽 암 위장 암 위 선암 위 선종"},
        {"id": "colon_cancer", "code": "colon_cancer", "color": "#4D79FF", "ko_name": "대장암", "keywords": "대장암 직장암 결장암 아랫배 암 대장 용종"},
        {"id": "liver_cancer", "code": "liver_cancer", "color": "#33CC33", "ko_name": "간암", "keywords": "간암 간 쪽에 혹 간경화 악성 간 경화 암"},
        {"id": "thyroid_cancer", "code": "thyroid_cancer", "color": "#FF9933", "ko_name": "갑상선암", "keywords": "갑상선암 목 쪽에 암 목에 혹 갑상선 결절"}
    ]
    collection.add(
        ids=[d["id"] for d in standard_diseases],
        documents=[d["keywords"] for d in standard_diseases],
        metadatas=[{"code": d["code"], "color": d["color"], "ko_name": d["ko_name"]} for d in standard_diseases]
    )


def get_disease_meta(user_disease_text: str):
    if not user_disease_text:
        return None
    text = str(user_disease_text).strip().lower()
    if text in ["none", "없음", "없으심", "건강", ""]:
        return None
    results = collection.query(query_texts=[user_disease_text], n_results=1)
    if results["metadatas"] and len(results["metadatas"][0]) > 0:
        meta = results["metadatas"][0][0]
        return {"type": meta["code"], "colour": meta["color"]}
    return {"type": "other", "colour": "#888888"}


def _norm_sex(value, default="F"):
    raw = str(value or "").strip().upper()
    if raw in ("남", "M", "MALE", "SON", "아들"):
        return "M"
    if raw in ("여", "F", "FEMALE", "DAUGHTER", "딸"):
        return "F"
    return default if default in ("M", "F") else "F"


def _age_value(person):
    age = (person or {}).get("age")
    if age in (None, "", "none"):
        return None
    text = str(age)
    if text.endswith("m"):
        return None
    try:
        return int(re.sub(r"[^\d]", "", text) or 0) or None
    except ValueError:
        return None


def _node(name, display_name, sex, extra=None):
    node = {"name": name, "display_name": display_name, "sex": sex}
    if extra:
        node.update(extra)
    return node


def _apply_health(node, person):
    if not person:
        return node
    if person.get("deceased"):
        node["status"] = 1
    age = _age_value(person)
    if age:
        node["age"] = age
    elif person.get("age"):
        node["display_name"] = f"{node['display_name']} {person['age']}"
    disease = get_disease_meta(person.get("disease"))
    if disease:
        node["diseases"] = [disease]
        node[disease["type"]] = True
    return node


def _has_identity(person):
    if not person:
        return False
    return bool(person.get("sex") or person.get("age") or person.get("disease") or person.get("deceased"))


def _reported(person):
    """True only after the user has given age, disease, or death. Default sex alone does not count."""
    if not isinstance(person, dict):
        return False
    return bool(person.get("age") or person.get("disease") or person.get("deceased"))


def _attach_children(nodes, parent_name, parent_sex, children, prefix, label_prefix):
    """Add a spouse and children the way pedigreejs addchild() does.

    The spouse is placed beside the parent. If the parent already has parents,
    the spouse copies those ids and sets noparents so the parent lines are not
    drawn. father/mother must be real people; 0 makes pedigreejs crash while
    looking up coordinates.
    """
    kids = [c for c in (children or []) if _has_identity(c)]
    if not kids:
        return
    parent_idx = next(i for i, n in enumerate(nodes) if n["name"] == parent_name)
    parent = nodes[parent_idx]
    partner_sex = "F" if parent_sex == "M" else "M"
    partner_name = f"{prefix}_partner"
    partner = {"name": partner_name, "sex": partner_sex, "noparents": True}
    if parent.get("mother") and parent.get("father"):
        partner["mother"] = parent["mother"]
        partner["father"] = parent["father"]
    else:
        partner["top_level"] = True

    if parent_sex == "F":
        nodes.insert(parent_idx, partner)
        parent_idx += 1
    else:
        nodes.insert(parent_idx + 1, partner)

    father = partner_name if parent_sex == "F" else parent_name
    mother = parent_name if parent_sex == "F" else partner_name
    insert_at = parent_idx + 1
    for i, child in enumerate(kids):
        sex = _norm_sex(child.get("sex"), "F")
        child_node = _apply_health(
            _node(
                f"{prefix}_ch{i+1}",
                f"{label_prefix}{i+1}",
                sex,
                {"father": father, "mother": mother},
            ),
            child,
        )
        nodes.insert(insert_at, child_node)
        insert_at += 1


def build_from_interview(interview: dict, sibling_count: int = 0):
    """
    Sample video rules:
    - Depth: grandparents -> parents/aunts-uncles -> proband/siblings/cousins -> children/nieces
    - Scope: nuclear family, paternal/maternal sibs + their children, both grandparent couples
    - No great-grandparents, no extra spouses except dummy partners for offspring
    """
    nodes = []
    self_info = interview.get("self") or {}
    siblings = interview.get("siblings") or []
    father = interview.get("father") or {"sex": "M"}
    mother = interview.get("mother") or {"sex": "F"}
    maternal_sibs = [s for s in (interview.get("maternalSibs") or []) if _has_identity(s)]
    paternal_sibs = [s for s in (interview.get("paternalSibs") or []) if _has_identity(s)]
    maternal_gf = interview.get("maternalGf")
    maternal_gm = interview.get("maternalGm")
    paternal_gf = interview.get("paternalGf")
    paternal_gm = interview.get("paternalGm")

    include_maternal_gp = bool(maternal_sibs or _reported(maternal_gf) or _reported(maternal_gm))
    include_paternal_gp = bool(paternal_sibs or _reported(paternal_gf) or _reported(paternal_gm))

    # Once either side has grandparents, draw both couples. Otherwise the
    # parent without grandparents is placed on the grandparent row and a
    # diagonal line cuts across the chart.
    show_gp = include_paternal_gp or include_maternal_gp
    if show_gp:
        nodes.append(_apply_health(_node("pgf", "친조부", "M", {"top_level": True}), paternal_gf))
        nodes.append(_apply_health(_node("pgm", "친조모", "F", {"top_level": True}), paternal_gm))
        nodes.append(_apply_health(_node("mgf", "외조부", "M", {"top_level": True}), maternal_gf))
        nodes.append(_apply_health(_node("mgm", "외조모", "F", {"top_level": True}), maternal_gm))
        father_extra = {"father": "pgf", "mother": "pgm"}
        mother_extra = {"father": "mgf", "mother": "mgm"}
    else:
        father_extra = {"top_level": True}
        mother_extra = {"top_level": True}

    # Paternal aunts and uncles must come before the father. pedigreejs assigns
    # left-to-right positions from dataset order. If the father is first, the
    # uncle and his children land between the father and the mother, and the
    # marriage line steps across them.
    for i, sib in enumerate(paternal_sibs):
        sex = _norm_sex(sib.get("sex"), "M")
        label = "고모" if sex == "F" else "삼촌"
        extra = {"father": "pgf", "mother": "pgm"} if show_gp else {"top_level": True}
        name = f"psib{i+1}"
        nodes.append(_apply_health(_node(name, f"{label}{i+1}", sex, extra), sib))
        _attach_children(nodes, name, sex, sib.get("children"), f"psib{i+1}", "사촌")

    nodes.append(_apply_health(_node("father", "아버지", "M", father_extra), father))
    nodes.append(_apply_health(_node("mother", "어머니", "F", mother_extra), mother))

    for i, sib in enumerate(maternal_sibs):
        sex = _norm_sex(sib.get("sex"), "M")
        label = "이모" if sex == "F" else "외삼촌"
        extra = {"father": "mgf", "mother": "mgm"} if show_gp else {"top_level": True}
        name = f"msib{i+1}"
        nodes.append(_apply_health(_node(name, f"{label}{i+1}", sex, extra), sib))
        _attach_children(nodes, name, sex, sib.get("children"), f"msib{i+1}", "사촌")

    p_sex = _norm_sex(self_info.get("sex"), "F")
    nodes.append(
        _apply_health(
            _node(
                "proband",
                "본인",
                p_sex,
                {"father": "father", "mother": "mother", "proband": True},
            ),
            self_info,
        )
    )
    _attach_children(nodes, "proband", p_sex, self_info.get("children"), "proband", "자녀")

    total_sibs = max(int(sibling_count or 0), len(siblings), int(interview.get("siblingCount") or 0))
    for i in range(total_sibs):
        s_data = siblings[i] if i < len(siblings) else {}
        sex = _norm_sex(s_data.get("sex"), "M")
        name = f"sib{i+1}"
        nodes.append(
            _apply_health(
                _node(name, f"형제{i+1}", sex, {"father": "father", "mother": "mother"}),
                s_data,
            )
        )
        _attach_children(nodes, name, sex, s_data.get("children"), name, "조카")

    return nodes


def generate_pedigree_data(patient_dialogue: str, sibling_count: int = 0, interview=None):
    if interview:
        return build_from_interview(interview, sibling_count)

    system_prompt = """
당신은 유전상담용 가계도 데이터 추출 전문 AI 보조원입니다.
작성 범위는 조부모~본인 자녀까지입니다. 증조부모는 넣지 마세요.
환자의 대화 내용을 분석하여 아래 JSON 구조로만 추출하세요.
"""
    response = ollama.chat(
        model="qwen2.5:7b",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"환자 대화: '{patient_dialogue}'\n설정된 형제 수: {sibling_count}명"},
        ],
        format="json",
    )
    parsed = json.loads(response["message"]["content"])
    interview = {
        "siblingCount": sibling_count,
        "self": {
            "sex": parsed.get("proband_gender"),
            "age": parsed.get("proband_age"),
            "disease": parsed.get("proband_disease"),
            "children": parsed.get("children") or [],
        },
        "siblings": parsed.get("siblings") or [],
        "father": {"sex": "M", "disease": parsed.get("father_disease")},
        "mother": {"sex": "F", "disease": parsed.get("mother_disease")},
        "maternalSibs": parsed.get("maternal_sibs") or [],
        "paternalSibs": parsed.get("paternal_sibs") or [],
        "maternalGf": parsed.get("maternal_gf") or {},
        "maternalGm": parsed.get("maternal_gm") or {},
        "paternalGf": parsed.get("paternal_gf") or {},
        "paternalGm": parsed.get("paternal_gm") or {},
    }
    return build_from_interview(interview, sibling_count)


if __name__ == "__main__":
    sample = {
        "siblingCount": 1,
        "self": {"sex": "F", "age": "40", "children": [{"sex": "M", "age": "24"}]},
        "siblings": [{"sex": "M", "age": "29", "children": [{"sex": "F", "age": "9m"}]}],
        "father": {"sex": "M", "age": "64"},
        "mother": {"sex": "F", "age": "61"},
        "maternalSibs": [
            {"sex": "M", "age": "69", "children": [{"sex": "F", "age": "20"}]},
            {"sex": "M", "age": "66", "children": [{"sex": "F", "age": "14"}, {"sex": "F", "age": "11m"}]},
        ],
        "paternalSibs": [
            {"sex": "F", "age": "60", "deceased": True, "disease": "breast_cancer", "children": [{"sex": "M"}, {"sex": "M"}, {"sex": "F"}]},
            {"sex": "F", "age": "60"},
        ],
        "maternalGf": {"sex": "M", "deceased": True, "disease": "고혈압"},
        "maternalGm": {"sex": "F", "deceased": True},
        "paternalGf": {"sex": "M", "deceased": True},
        "paternalGm": {"sex": "F", "deceased": True},
    }
    print(json.dumps(build_from_interview(sample, 1), ensure_ascii=False, indent=2))
