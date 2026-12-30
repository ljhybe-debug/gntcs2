"use client";

import { FormEvent, KeyboardEvent, useState } from "react";
import { AnswerSpec, AnswerValues, PersonInfo, Sex, StructuredAnswer } from "@/lib/counselingFlow";

const MAX_COUNT = 15;
const MAX_AGE = 120;
const UNKNOWN = "unknown";

const COUNTS = Array.from({ length: MAX_COUNT + 1 }, (_, i) => String(i));
const YEARS = Array.from({ length: MAX_AGE }, (_, i) => String(i + 1));
const MONTHS = Array.from({ length: 11 }, (_, i) => `${i + 1}m`);

const fieldClass =
  "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2";
const submitClass =
  "shrink-0 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:bg-slate-300";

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
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${fieldClass} flex-1`}
    >
      <option value="" disabled>
        {label} 선택
      </option>
      {COUNTS.map((n) => (
        <option key={n} value={n}>
          {n}명
        </option>
      ))}
    </select>
  );
}

function SexSelect({
  label = "성별",
  placeholder = "성별",
  value,
  child,
  onChange
}: {
  label?: string;
  placeholder?: string;
  value: string;
  child?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${fieldClass} flex-1`}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      <option value="M">{sexLabel("M", child)}</option>
      <option value="F">{sexLabel("F", child)}</option>
    </select>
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
  const yearOptions = YEARS.map((age) => (
    <option key={age} value={age}>
      {ageLabel(age)}
    </option>
  ));
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${fieldClass} flex-1`}
    >
      <option value="" disabled>
        나이 선택
      </option>
      {allowUnknown ? <option value={UNKNOWN}>모름</option> : null}
      {child ? (
        <>
          <optgroup label="개월">
            {MONTHS.map((age) => (
              <option key={age} value={age}>
                {ageLabel(age)}
              </option>
            ))}
          </optgroup>
          <optgroup label="세">{yearOptions}</optgroup>
        </>
      ) : (
        yearOptions
      )}
    </select>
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
}

export default function AnswerInput({ spec, allowDigits, previous, onSubmit }: AnswerInputProps) {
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

  const submitButton = (
    <button type="submit" disabled={!ready} className={submitClass}>
      전송
    </button>
  );

  const digitHint = digitBlocked ? (
    <p className="text-xs text-red-600" role="status">
      {spec.kind === "text" ? "이 칸에는 숫자를 입력할 수 없습니다." : "숫자는 선택 상자에서 골라 주세요."}
    </p>
  ) : null;

  if (spec.kind === "count" || spec.kind === "sex" || spec.kind === "age") {
    return (
      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        {spec.kind === "count" ? (
          <CountSelect label={spec.label} value={count} onChange={setCount} />
        ) : spec.kind === "sex" ? (
          <SexSelect value={sex} placeholder="성별 선택" onChange={setSex} />
        ) : (
          <AgeSelect value={age} onChange={setAge} />
        )}
        {submitButton}
      </form>
    );
  }

  if (spec.kind === "person") {
    return (
      <form onSubmit={handleSubmit} className="mt-3 space-y-2">
        <div className="flex gap-2">
          {spec.askSex ? <SexSelect value={sex} child={spec.child} onChange={setSex} /> : null}
          <AgeSelect value={age} child={spec.child} allowUnknown onChange={setAge} />
          {spec.askHealth ? (
            <select
              aria-label="생존 여부"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={`${fieldClass} flex-1`}
            >
              <option value="alive">생존</option>
              <option value="deceased">사망</option>
            </select>
          ) : (
            submitButton
          )}
        </div>
        {spec.askHealth ? (
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="질환"
              value={text}
              onChange={(e) => updateText(e.target.value)}
              placeholder="질환 또는 사망 원인 (없으면 비워 두세요)"
              className={`${fieldClass} flex-1`}
            />
            {submitButton}
          </div>
        ) : null}
        {digitHint}
      </form>
    );
  }

  if (spec.kind === "children") {
    return (
      <form onSubmit={handleSubmit} className="mt-3 space-y-2">
        <div className="flex gap-2">
          <CountSelect label="자녀 수" value={count} onChange={updateRowCount} />
          {submitButton}
        </div>
        {rows.length > 0 ? (
          <div className="max-h-48 space-y-2 overflow-y-auto p-0.5">
            {rows.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-xs font-medium text-slate-500">자녀 {i + 1}</span>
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
            ))}
          </div>
        ) : null}
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2">
      <div className="flex gap-2">
        <textarea
          rows={2}
          value={text}
          onChange={(e) => updateText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="답변을 입력하세요. Enter로 전송, Shift+Enter로 줄바꿈"
          className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
        />
        {submitButton}
      </div>
      {digitHint}
    </form>
  );
}
