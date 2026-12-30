"use client";

import { FormEvent, KeyboardEvent, ReactNode, useState } from "react";
import { AnswerSpec, AnswerValues, PersonInfo, Sex, StructuredAnswer } from "@/lib/counselingFlow";

const MAX_COUNT = 15;
const MAX_AGE = 120;
const UNKNOWN = "unknown";

const COUNTS = Array.from({ length: MAX_COUNT + 1 }, (_, i) => String(i));
const YEARS = Array.from({ length: MAX_AGE }, (_, i) => String(i + 1));
const MONTHS = Array.from({ length: 11 }, (_, i) => `${i + 1}m`);
const DECADES = Array.from({ length: 11 }, (_, i) => ({
  label: i === 0 ? "10세 미만" : i === 10 ? "100세 이상" : `${i * 10}대`,
  years: YEARS.filter((age) => Math.min(Math.floor(Number(age) / 10), 10) === i)
}));

const DIGITS = /[0-9０-９]/g;

function stripDigits(value: string) {
  return value.replace(DIGITS, "");
}

function ageLabel(age: string) {
  if (age === UNKNOWN) return "나이 모름";
  return age.endsWith("m") ? `${age.slice(0, -1)}개월` : `${age}세`;
}

function sexLabel(sex: Sex, child?: boolean) {
  if (child) return sex === "M" ? "아들" : "딸";
  return sex === "M" ? "남" : "여";
}

function cleanDisease(value: string) {
  const text = value.trim();
  if (/^(없음|없어요|없습니다|무|건강|건강함|건강해요|건강합니다|건강하세요|특이사항 없음|모름)$/.test(text)) {
    return undefined;
  }
  return text || undefined;
}

function toPerson(sex: string, age: string): Omit<PersonInfo, "children"> {
  const person: Omit<PersonInfo, "children"> = {};
  if (sex === "M" || sex === "F") person.sex = sex;
  if (age && age !== UNKNOWN) person.age = age;
  return person;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="field-label">
        {label}
        {hint ? <span className="ml-1.5 font-normal text-[#4a5565]">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

function CountSelect({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="" disabled>
          눌러서 선택하세요
        </option>
        {COUNTS.map((n) => (
          <option key={n} value={n}>
            {n === "0" ? "0명 (없음)" : `${n}명`}
          </option>
        ))}
      </select>
    </Field>
  );
}

function SexSelect({
  label = "성별",
  value,
  child,
  onChange
}: {
  label?: string;
  value: string;
  child?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="성별">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="" disabled>
          선택하세요
        </option>
        <option value="M">{child ? "아들" : "남자"}</option>
        <option value="F">{child ? "딸" : "여자"}</option>
      </select>
    </Field>
  );
}

function AgeSelect({
  label = "나이",
  value,
  child,
  allowUnknown,
  onChange
}: {
  label?: string;
  value: string;
  child?: boolean;
  allowUnknown?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="나이">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="" disabled>
          선택하세요
        </option>
        {allowUnknown ? <option value={UNKNOWN}>모름</option> : null}
        {child ? (
          <optgroup label="1세 미만">
            {MONTHS.map((age) => (
              <option key={age} value={age}>
                {ageLabel(age)}
              </option>
            ))}
          </optgroup>
        ) : null}
        {DECADES.map((decade) => (
          <optgroup key={decade.label} label={decade.label}>
            {decade.years.map((age) => (
              <option key={age} value={age}>
                {ageLabel(age)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}

export interface PreviousAnswer {
  text: string;
  values: AnswerValues;
}

interface Draft {
  count: string;
  sex: string;
  age: string;
  status: string;
  text: string;
  rows: { sex: string; age: string }[];
}

function countValue(count?: number) {
  const value = count === undefined ? "" : String(count);
  return COUNTS.includes(value) ? value : "";
}

function ageValue(age: string | undefined, child?: boolean, allowUnknown?: boolean) {
  if (!age) return allowUnknown ? UNKNOWN : "";
  if (YEARS.includes(age) || (child && MONTHS.includes(age))) return age;
  return "";
}

function initialDraft(spec: AnswerSpec, allowDigits: boolean | undefined, previous?: PreviousAnswer): Draft {
  const draft: Draft = { count: "", sex: "", age: "", status: "alive", text: "", rows: [] };
  if (!previous) return draft;
  const { count, person, children } = previous.values;
  switch (spec.kind) {
    case "count":
      draft.count = countValue(count);
      break;
    case "sex":
      draft.sex = person?.sex || "";
      break;
    case "age":
      draft.age = ageValue(person?.age);
      break;
    case "person":
      if (person) {
        draft.sex = spec.askSex ? person.sex || "" : "";
        draft.age = ageValue(person.age, spec.child, true);
        if (spec.askHealth) {
          draft.status = person.deceased ? "deceased" : "alive";
          draft.text = stripDigits(person.disease || "");
        }
      }
      break;
    case "children":
      if (children && countValue(children.length)) {
        draft.count = countValue(children.length);
        draft.rows = children.map((child) => ({
          sex: child.sex || "",
          age: ageValue(child.age, true, true)
        }));
      }
      break;
    default:
      draft.text = allowDigits ? previous.text : stripDigits(previous.text);
  }
  return draft;
}

interface AnswerInputProps {
  spec: AnswerSpec;
  allowDigits?: boolean;
  previous?: PreviousAnswer;
  onSubmit: (text: string, structured?: StructuredAnswer) => void;
  onBack?: () => void;
}

export default function AnswerInput({ spec, allowDigits, previous, onSubmit, onBack }: AnswerInputProps) {
  const [initial] = useState(() => initialDraft(spec, allowDigits, previous));
  const [count, setCount] = useState(initial.count);
  const [sex, setSex] = useState(initial.sex);
  const [age, setAge] = useState(initial.age);
  const [status, setStatus] = useState(initial.status);
  const [text, setText] = useState(initial.text);
  const [rows, setRows] = useState(initial.rows);
  const [digitBlocked, setDigitBlocked] = useState(false);

  const updateText = (value: string) => {
    if (allowDigits) {
      setText(value);
      return;
    }
    const cleaned = stripDigits(value);
    setDigitBlocked(cleaned !== value);
    setText(cleaned);
  };

  const updateRowCount = (value: string) => {
    setCount(value);
    const n = Number(value);
    setRows((prev) => Array.from({ length: n }, (_, i) => prev[i] || { sex: "", age: "" }));
  };

  const updateRow = (index: number, patch: Partial<{ sex: string; age: string }>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  let ready = false;
  switch (spec.kind) {
    case "count":
      ready = count !== "";
      break;
    case "sex":
      ready = sex !== "";
      break;
    case "age":
      ready = age !== "";
      break;
    case "person":
      ready = age !== "" && (!spec.askSex || sex !== "");
      break;
    case "children":
      ready = count !== "" && rows.every((row) => row.sex && row.age);
      break;
    default:
      ready = text.trim() !== "";
  }

  const submit = () => {
    if (!ready) return;
    switch (spec.kind) {
      case "count":
        onSubmit(`${count}명`);
        return;
      case "sex":
        onSubmit(sexLabel(sex as Sex));
        return;
      case "age":
        onSubmit(ageLabel(age));
        return;
      case "person": {
        const person = toPerson(sex, age);
        const parts: string[] = [];
        if (person.sex) parts.push(sexLabel(person.sex, spec.child));
        parts.push(ageLabel(age));
        if (spec.askHealth) {
          person.deceased = status === "deceased";
          parts.push(person.deceased ? "사망" : "생존");
          const disease = cleanDisease(text);
          if (disease) {
            person.disease = disease;
            parts.push(disease);
          }
        }
        onSubmit(parts.join(", "), { person });
        return;
      }
      case "children": {
        if (rows.length === 0) {
          onSubmit("없음", { children: [] });
          return;
        }
        const children = rows.map((row) => ({ ...toPerson(row.sex, row.age), children: [] }));
        const summary = rows
          .map((row) => `${sexLabel(row.sex as Sex, true)} ${ageLabel(row.age)}`)
          .join(", ");
        onSubmit(summary, { children });
        return;
      }
      default:
        onSubmit(text);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const gridClass = "grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3";
  let fields: ReactNode;

  if (spec.kind === "count") {
    fields = <CountSelect label={spec.label} value={count} onChange={setCount} />;
  } else if (spec.kind === "sex") {
    fields = <SexSelect value={sex} onChange={setSex} />;
  } else if (spec.kind === "age") {
    fields = <AgeSelect value={age} onChange={setAge} />;
  } else if (spec.kind === "person") {
    fields = (
      <>
        <div className={gridClass}>
          {spec.askSex ? <SexSelect value={sex} child={spec.child} onChange={setSex} /> : null}
          <AgeSelect value={age} child={spec.child} allowUnknown onChange={setAge} />
          {spec.askHealth ? (
            <Field label="생존 여부">
              <select
                aria-label="생존 여부"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="field"
              >
                <option value="alive">생존</option>
                <option value="deceased">사망</option>
              </select>
            </Field>
          ) : null}
        </div>
        {spec.askHealth ? (
          <Field label={status === "deceased" ? "질환 또는 사망 원인" : "질환"} hint="(없으면 비워 두세요)">
            <input
              type="text"
              aria-label="질환"
              value={text}
              onChange={(e) => updateText(e.target.value)}
              placeholder="예: 위암"
              className="field"
            />
          </Field>
        ) : null}
      </>
    );
  } else if (spec.kind === "children") {
    fields = (
      <>
        <CountSelect label="자녀 수" value={count} onChange={updateRowCount} />
        {rows.map((row, i) => (
          <fieldset key={i} className="rounded-xl border border-[#c5cdd8] bg-white p-3">
            <legend className="px-1.5 font-bold">{i + 1}번째 자녀</legend>
            <div className={gridClass}>
              <SexSelect
                label={`자녀 ${i + 1} 성별`}
                value={row.sex}
                child
                onChange={(value) => updateRow(i, { sex: value })}
              />
              <AgeSelect
                label={`자녀 ${i + 1} 나이`}
                value={row.age}
                child
                allowUnknown
                onChange={(value) => updateRow(i, { age: value })}
              />
            </div>
          </fieldset>
        ))}
      </>
    );
  } else {
    fields = (
      <Field label="추가로 남길 내용" hint="(선택)">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => updateText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="더 알려 주실 내용을 적어 주세요."
          className="field resize-y"
        />
      </Field>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {fields}
      {digitBlocked ? (
        <p className="font-bold text-[#b42318]" role="alert">
          {spec.kind === "text" ? "이 칸에는 숫자를 입력할 수 없습니다." : "나이는 위의 나이 칸에서 골라 주세요."}
        </p>
      ) : null}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onBack} disabled={!onBack} className="btn-neutral shrink-0">
          <span aria-hidden="true">←</span> 이전
        </button>
        <button type="submit" disabled={!ready} className="btn-primary flex-1">
          {spec.kind === "text" ? (
            "내용 남기기"
          ) : !ready ? (
            "항목을 선택해 주세요"
          ) : (
            <>
              다음 <span aria-hidden="true">→</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
