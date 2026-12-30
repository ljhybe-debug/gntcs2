export type Sex = "M" | "F";

export interface PersonInfo {
  sex?: Sex;
  age?: string;
  deceased?: boolean;
  disease?: string;
  childCount?: number;
  children: PersonInfo[];
}

export interface Interview {
  siblingCount: number;
  self: PersonInfo;
  siblings: PersonInfo[];
  father: PersonInfo;
  mother: PersonInfo;
  maternalSibCount: number;
  paternalSibCount: number;
  maternalSibs: PersonInfo[];
  paternalSibs: PersonInfo[];
  maternalGf: PersonInfo;
  maternalGm: PersonInfo;
  paternalGf: PersonInfo;
  paternalGm: PersonInfo;
}

export type Step =
  | { id: "sibling_count" }
  | { id: "self_sex" }
  | { id: "self_age" }
  | { id: "self_child_count" }
  | { id: "self_child"; i: number }
  | { id: "sib"; i: number }
  | { id: "sib_child_count"; i: number }
  | { id: "sib_child"; i: number; j: number }
  | { id: "father_info" }
  | { id: "mother_info" }
  | { id: "maternal_sib_count" }
  | { id: "maternal_sib"; i: number }
  | { id: "maternal_sib_children"; i: number }
  | { id: "maternal_gf" }
  | { id: "maternal_gm" }
  | { id: "paternal_sib_count" }
  | { id: "paternal_sib"; i: number }
  | { id: "paternal_sib_children"; i: number }
  | { id: "paternal_gf" }
  | { id: "paternal_gm" }
  | { id: "done" };

export interface FlowState {
  interview: Interview;
  step: Step;
}

function blankPerson(): PersonInfo {
  return { children: [] };
}

export function createFlowState(): FlowState {
  return {
    interview: {
      siblingCount: 0,
      self: blankPerson(),
      siblings: [],
      father: { ...blankPerson(), sex: "M" },
      mother: { ...blankPerson(), sex: "F" },
      maternalSibCount: 0,
      paternalSibCount: 0,
      maternalSibs: [],
      paternalSibs: [],
      maternalGf: { ...blankPerson(), sex: "M" },
      maternalGm: { ...blankPerson(), sex: "F" },
      paternalGf: { ...blankPerson(), sex: "M" },
      paternalGm: { ...blankPerson(), sex: "F" }
    },
    step: { id: "sibling_count" }
  };
}

export function questionText(step: Step): string {
  switch (step.id) {
    case "sibling_count":
      return "안녕하세요. 가계도 작성을 위해 여쭤볼게요. 본인의 형제/자매는 몇 명이신가요? 본인은 제외하고 선택해 주세요.";
    case "self_sex":
      return "본인의 성별은 어떻게 되시나요? (남 / 여)";
    case "self_age":
      return "본인의 나이는 어떻게 되시나요?";
    case "self_child_count":
      return "본인에게 자녀가 있으신가요? 몇 명인지 선택해 주세요. 없으면 0명입니다.";
    case "self_child":
      return `${step.i + 1}째 자녀의 성별과 나이를 알려 주세요.`;
    case "sib":
      return `형제/자매 ${step.i + 1}번째 분의 성별과 나이를 알려 주세요.`;
    case "sib_child_count":
      return `그 형제/자매 분은 자녀가 몇 명이신가요? 없으면 0명입니다.`;
    case "sib_child":
      return `그 분의 ${step.j + 1}째 자녀(조카)의 성별과 나이를 알려 주세요.`;
    case "father_info":
      return "아버님은 올해 몇 세이시고, 건강하신가요? 질환이 있거나 돌아가셨다면 함께 알려 주세요.";
    case "mother_info":
      return "어머님은 올해 몇 세이시고, 건강하신가요? 질환이 있거나 돌아가셨다면 함께 알려 주세요.";
    case "maternal_sib_count":
      return "어머님의 형제/자매는 몇 분이신가요? 어머님은 제외하고 선택해 주세요. 외가 쪽으로 한 세대만 확인합니다.";
    case "maternal_sib":
      return `어머님 형제/자매 ${step.i + 1}번째 분의 성별, 나이, 생존 여부, 질환을 알려 주세요.`;
    case "maternal_sib_children":
      return "그 분의 자녀(사촌)가 몇 명인지, 각 자녀의 성별과 나이를 알려 주세요. 없으면 0명입니다.";
    case "maternal_gf":
      return "외할아버지께서는 생존해 계신가요? 연세나 사망 원인, 질환을 알려 주세요.";
    case "maternal_gm":
      return "외할머니께서는 생존해 계신가요? 연세나 사망 원인, 질환을 알려 주세요.";
    case "paternal_sib_count":
      return "아버님의 형제/자매는 몇 분이신가요? 아버님은 제외하고 선택해 주세요. 친가 쪽으로 한 세대만 확인합니다.";
    case "paternal_sib":
      return `아버님 형제/자매 ${step.i + 1}번째 분의 성별, 나이, 생존 여부, 질환을 알려 주세요.`;
    case "paternal_sib_children":
      return "그 분의 자녀(사촌)가 몇 명인지, 각 자녀의 성별과 나이를 알려 주세요. 없으면 0명입니다.";
    case "paternal_gf":
      return "친할아버지께서는 생존해 계신가요? 연세나 사망 원인, 질환을 알려 주세요.";
    case "paternal_gm":
      return "친할머니께서는 생존해 계신가요? 연세나 사망 원인, 질환을 알려 주세요.";
    case "done":
      return "감사합니다. 작성 범위는 조부모부터 본인 자녀(조카)까지입니다. 오른쪽 가계도를 확인해 주세요. 추가로 남길 내용이 있으면 입력하셔도 됩니다.";
  }
}

export function parseCount(text: string): number {
  if (/없|모름|해당/.test(text)) return 0;
  const match = text.replace(/,/g, "").match(/\d+/);
  return match ? Number(match[0]) : 0;
}

export function parseSex(text: string): Sex | undefined {
  if (/여|딸|언니|누나|고모|이모|할머니/.test(text) && !/아들/.test(text)) return "F";
  if (/남|아들|형|오빠|삼촌|백부|숙부|할아버지/.test(text)) return "M";
  return undefined;
}

export function parseAge(text: string): string | undefined {
  const month = text.match(/(\d+)\s*개월/);
  if (month) return `${month[1]}m`;
  const year = text.match(/(\d+)\s*(세|살|년)?/);
  if (year) return year[1];
  return undefined;
}

export function parseDeceased(text: string): boolean {
  return /돌아가|사망|작고|작고하|별세|죽은/.test(text);
}

export function parseDisease(text: string): string | undefined {
  if (/없|건강|특이/.test(text) && !/암|염|병|중풍|당뇨|혈압|경색/.test(text)) {
    return undefined;
  }
  const cleaned = text
    .replace(/돌아가셨습니다|돌아가셨어요|사망|생존|건강하세요|건강합니다/g, "")
    .trim();
  return cleaned || undefined;
}

function parsePersonBlob(text: string, fallback?: PersonInfo): PersonInfo {
  const person: PersonInfo = { ...(fallback || blankPerson()), children: fallback?.children || [] };
  const sex = parseSex(text);
  if (sex) person.sex = sex;
  const age = parseAge(text);
  if (age) person.age = age;
  if (parseDeceased(text)) person.deceased = true;
  const disease = parseDisease(text);
  if (disease) person.disease = disease;
  return person;
}

function parseChildrenList(text: string): PersonInfo[] {
  if (/^없|^0명|^해당/.test(text.trim())) return [];
  const parts = text.split(/,|그리고|와|과|\//).map((s) => s.trim()).filter(Boolean);
  const children: PersonInfo[] = [];
  for (const part of parts) {
    const child = parsePersonBlob(part);
    if (child.sex || child.age) children.push(child);
  }
  return children;
}

function nextAfterSelfChildren(interview: Interview): Step {
  if (interview.siblingCount > 0) return { id: "sib", i: 0 };
  return { id: "father_info" };
}

function nextAfterSiblings(interview: Interview, i: number): Step {
  if (i + 1 < interview.siblingCount) return { id: "sib", i: i + 1 };
  return { id: "father_info" };
}

export type AnswerSpec =
  | { kind: "count"; label: string }
  | { kind: "sex" }
  | { kind: "age" }
  | { kind: "person"; askSex: boolean; askHealth: boolean; child?: boolean }
  | { kind: "children" }
  | { kind: "text" };

export function answerSpec(step: Step): AnswerSpec {
  switch (step.id) {
    case "sibling_count":
    case "maternal_sib_count":
    case "paternal_sib_count":
      return { kind: "count", label: "형제/자매 수" };
    case "self_child_count":
    case "sib_child_count":
      return { kind: "count", label: "자녀 수" };
    case "self_sex":
      return { kind: "sex" };
    case "self_age":
      return { kind: "age" };
    case "self_child":
    case "sib_child":
      return { kind: "person", askSex: true, askHealth: false, child: true };
    case "sib":
      return { kind: "person", askSex: true, askHealth: false };
    case "maternal_sib":
    case "paternal_sib":
      return { kind: "person", askSex: true, askHealth: true };
    case "father_info":
    case "mother_info":
    case "maternal_gf":
    case "maternal_gm":
    case "paternal_gf":
    case "paternal_gm":
      return { kind: "person", askSex: false, askHealth: true };
    case "maternal_sib_children":
    case "paternal_sib_children":
      return { kind: "children" };
    default:
      return { kind: "text" };
  }
}

export const STAGES = ["본인·자녀", "형제자매", "부모님", "외가", "친가"];

/** Index into STAGES; STAGES.length once the interview is finished. */
export function stageIndex(step: Step): number {
  if (step.id === "done") return STAGES.length;
  if (step.id.startsWith("paternal")) return 4;
  if (step.id.startsWith("maternal")) return 3;
  if (step.id === "father_info" || step.id === "mother_info") return 2;
  if (step.id.startsWith("sib") && step.id !== "sibling_count") return 1;
  return 0;
}

export interface StructuredAnswer {
  person?: Omit<PersonInfo, "children">;
  children?: PersonInfo[];
}

export function applyAnswer(state: FlowState, raw: string, structured?: StructuredAnswer): FlowState {
  const text = raw.trim();
  const interview: Interview = JSON.parse(JSON.stringify(state.interview));
  const step = state.step;
  let next: Step = step;
  const readPerson = (fallback?: PersonInfo): PersonInfo =>
    structured?.person
      ? { ...(fallback || blankPerson()), ...structured.person, children: fallback?.children || [] }
      : parsePersonBlob(text, fallback);
  const readChildren = (): PersonInfo[] => structured?.children ?? parseChildrenList(text);

  switch (step.id) {
    case "sibling_count": {
      interview.siblingCount = parseCount(text);
      interview.siblings = Array.from({ length: interview.siblingCount }, () => blankPerson());
      next = { id: "self_sex" };
      break;
    }
    case "self_sex": {
      interview.self.sex = parseSex(text) || "F";
      next = { id: "self_age" };
      break;
    }
    case "self_age": {
      interview.self.age = parseAge(text) || text;
      next = { id: "self_child_count" };
      break;
    }
    case "self_child_count": {
      const n = parseCount(text);
      interview.self.childCount = n;
      interview.self.children = Array.from({ length: n }, () => blankPerson());
      next = n > 0 ? { id: "self_child", i: 0 } : nextAfterSelfChildren(interview);
      break;
    }
    case "self_child": {
      interview.self.children[step.i] = readPerson(interview.self.children[step.i]);
      if (step.i + 1 < (interview.self.childCount || 0)) {
        next = { id: "self_child", i: step.i + 1 };
      } else {
        next = nextAfterSelfChildren(interview);
      }
      break;
    }
    case "sib": {
      interview.siblings[step.i] = readPerson(interview.siblings[step.i]);
      next = { id: "sib_child_count", i: step.i };
      break;
    }
    case "sib_child_count": {
      const n = parseCount(text);
      interview.siblings[step.i].childCount = n;
      interview.siblings[step.i].children = Array.from({ length: n }, () => blankPerson());
      next =
        n > 0
          ? { id: "sib_child", i: step.i, j: 0 }
          : nextAfterSiblings(interview, step.i);
      break;
    }
    case "sib_child": {
      interview.siblings[step.i].children[step.j] = readPerson(interview.siblings[step.i].children[step.j]);
      if (step.j + 1 < (interview.siblings[step.i].childCount || 0)) {
        next = { id: "sib_child", i: step.i, j: step.j + 1 };
      } else {
        next = nextAfterSiblings(interview, step.i);
      }
      break;
    }
    case "father_info": {
      interview.father = readPerson(interview.father);
      interview.father.sex = "M";
      next = { id: "mother_info" };
      break;
    }
    case "mother_info": {
      interview.mother = readPerson(interview.mother);
      interview.mother.sex = "F";
      next = { id: "maternal_sib_count" };
      break;
    }
    case "maternal_sib_count": {
      interview.maternalSibCount = parseCount(text);
      interview.maternalSibs = Array.from({ length: interview.maternalSibCount }, () => blankPerson());
      next =
        interview.maternalSibCount > 0
          ? { id: "maternal_sib", i: 0 }
          : { id: "maternal_gf" };
      break;
    }
    case "maternal_sib": {
      interview.maternalSibs[step.i] = readPerson(interview.maternalSibs[step.i]);
      next = { id: "maternal_sib_children", i: step.i };
      break;
    }
    case "maternal_sib_children": {
      interview.maternalSibs[step.i].children = readChildren();
      if (step.i + 1 < interview.maternalSibCount) {
        next = { id: "maternal_sib", i: step.i + 1 };
      } else {
        next = { id: "maternal_gf" };
      }
      break;
    }
    case "maternal_gf": {
      interview.maternalGf = readPerson(interview.maternalGf);
      interview.maternalGf.sex = "M";
      next = { id: "maternal_gm" };
      break;
    }
    case "maternal_gm": {
      interview.maternalGm = readPerson(interview.maternalGm);
      interview.maternalGm.sex = "F";
      next = { id: "paternal_sib_count" };
      break;
    }
    case "paternal_sib_count": {
      interview.paternalSibCount = parseCount(text);
      interview.paternalSibs = Array.from({ length: interview.paternalSibCount }, () => blankPerson());
      next =
        interview.paternalSibCount > 0
          ? { id: "paternal_sib", i: 0 }
          : { id: "paternal_gf" };
      break;
    }
    case "paternal_sib": {
      interview.paternalSibs[step.i] = readPerson(interview.paternalSibs[step.i]);
      next = { id: "paternal_sib_children", i: step.i };
      break;
    }
    case "paternal_sib_children": {
      interview.paternalSibs[step.i].children = readChildren();
      if (step.i + 1 < interview.paternalSibCount) {
        next = { id: "paternal_sib", i: step.i + 1 };
      } else {
        next = { id: "paternal_gf" };
      }
      break;
    }
    case "paternal_gf": {
      interview.paternalGf = readPerson(interview.paternalGf);
      interview.paternalGf.sex = "M";
      next = { id: "paternal_gm" };
      break;
    }
    case "paternal_gm": {
      interview.paternalGm = readPerson(interview.paternalGm);
      interview.paternalGm.sex = "F";
      next = { id: "done" };
      break;
    }
    case "done":
      next = { id: "done" };
      break;
  }

  return { interview, step: next };
}

export const DONE_MESSAGE = questionText({ id: "done" });

export interface RecordedAnswer {
  text: string;
  answer?: StructuredAnswer;
}

export function replayAnswers(answers: RecordedAnswer[]): FlowState {
  return answers.reduce(
    (state, recorded) => applyAnswer(state, recorded.text, recorded.answer),
    createFlowState()
  );
}

export interface AnswerValues {
  count?: number;
  person?: PersonInfo;
  children?: PersonInfo[];
}

/** Values that the answer to `step` wrote into `interview`. */
export function answerValues(interview: Interview, step: Step): AnswerValues {
  switch (step.id) {
    case "sibling_count":
      return { count: interview.siblingCount };
    case "self_sex":
    case "self_age":
      return { person: interview.self };
    case "self_child_count":
      return { count: interview.self.childCount };
    case "self_child":
      return { person: interview.self.children[step.i] };
    case "sib":
      return { person: interview.siblings[step.i] };
    case "sib_child_count":
      return { count: interview.siblings[step.i]?.childCount };
    case "sib_child":
      return { person: interview.siblings[step.i]?.children[step.j] };
    case "father_info":
      return { person: interview.father };
    case "mother_info":
      return { person: interview.mother };
    case "maternal_sib_count":
      return { count: interview.maternalSibCount };
    case "maternal_sib":
      return { person: interview.maternalSibs[step.i] };
    case "maternal_sib_children":
      return { children: interview.maternalSibs[step.i]?.children };
    case "maternal_gf":
      return { person: interview.maternalGf };
    case "maternal_gm":
      return { person: interview.maternalGm };
    case "paternal_sib_count":
      return { count: interview.paternalSibCount };
    case "paternal_sib":
      return { person: interview.paternalSibs[step.i] };
    case "paternal_sib_children":
      return { children: interview.paternalSibs[step.i]?.children };
    case "paternal_gf":
      return { person: interview.paternalGf };
    case "paternal_gm":
      return { person: interview.paternalGm };
    default:
      return {};
  }
}
