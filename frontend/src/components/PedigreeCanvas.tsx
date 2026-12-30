"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

interface PedigreeProps {
  dataset: any[];
}

declare global {
  interface Window {
    pedigreejs?: {
      pedigreejs?: { build: (opts: Record<string, unknown>) => unknown };
      build?: (opts: Record<string, unknown>) => unknown;
    };
    d3?: unknown;
    jQuery?: unknown;
  }
}

const PEDIGREE_JS =
  "https://cdn.jsdelivr.net/gh/CCGE-BOADICEA/pedigreejs@master/build/pedigreejs.v5.0.2.min.js";
const PEDIGREE_CSS = "/pedigreejs.v5.0.2.min.css";
const JQUERY_JS = "https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js";
const D3_JS = "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js";

const SYMBOL = 36;
const ROW_HEIGHT = 170;
const MIN_SCALE = 0.4;
const MAX_SCALE = 2;

const DISEASES = [
  { type: "breast_cancer", colour: "#FF4D4D" },
  { type: "stomach_cancer", colour: "#4DA6FF" },
  { type: "colon_cancer", colour: "#4D79FF" },
  { type: "liver_cancer", colour: "#33CC33" },
  { type: "thyroid_cancer", colour: "#FF9933" }
];

function toPedigreeDataset(dataset: any[]) {
  return JSON.parse(JSON.stringify(dataset)).map((node: any) => {
    if (Array.isArray(node.diseases)) {
      for (const d of node.diseases) {
        if (d?.type) node[d.type] = true;
      }
    }
    if (node.display_name) {
      const months = String(node.display_name).match(/^(.*) (\d+)m$/);
      node.name_label = months ? months[1] : node.display_name;
      if (months) node.age_label = `${months[2]}개월`;
      else if (node.age) node.age_label = `${node.age}세`;
      delete node.display_name;
    }
    return node;
  });
}

function countGenerations(dataset: any[]) {
  const byName = new Map(dataset.map((node) => [node.name, node]));
  let deepest = 1;
  for (const node of dataset) {
    let depth = 1;
    let current = node;
    while (current?.mother && byName.has(current.mother) && depth < 10) {
      current = byName.get(current.mother);
      depth += 1;
    }
    deepest = Math.max(deepest, depth);
  }
  return deepest;
}

function buildPedigree(opts: Record<string, unknown>) {
  const pj = window.pedigreejs;
  if (!pj) throw new Error("pedigreejs global is missing");
  if (pj.pedigreejs?.build) return pj.pedigreejs.build(opts);
  if (pj.build) return pj.build(opts);
  throw new Error("pedigreejs.build is not available");
}

/** Tidies the rendered SVG and returns its natural size. */
function styleDiagram(container: HTMLElement) {
  const svg = container.querySelector("svg");
  const diagram = container.querySelector<SVGGElement>("g.diagram");
  if (!svg || !diagram) return null;

  // Keep the built-in pan/zoom from shifting the drawing out of view.
  (window.d3 as any)?.select(svg).on(".zoom", null);
  svg.style.touchAction = "auto";
  svg.querySelector(":scope > rect")?.remove();
  diagram.removeAttribute("transform");

  diagram.querySelectorAll(":scope > path").forEach((path) => {
    path.setAttribute("stroke-width", "2");
    // Lower the horizontal branch so it clears the labels under each symbol.
    const d = path.getAttribute("d") || "";
    const branch = d.match(/^(M[-\d.]+,([-\d.]+))V[-\d.]+(H[-\d.]+V([-\d.]+))$/);
    if (branch) {
      const top = Number(branch[2]);
      const bottom = Number(branch[4]);
      path.setAttribute("d", `${branch[1]}V${top + (bottom - top) * 0.64}${branch[3]}`);
    }
  });
  diagram.querySelectorAll(":scope > line").forEach((line) => line.setAttribute("stroke-width", "2.5"));

  diagram.querySelectorAll(":scope > g").forEach((group) => {
    const border = group.querySelector(":scope > path");
    if (border) {
      border.setAttribute("stroke", "#111827");
      border.setAttribute("stroke-width", "2.5");
      // The fill is drawn after the outline and hides half of it.
      group.querySelector(":scope > g")?.after(border);
    }
    group.querySelectorAll(":scope > line").forEach((line) => line.setAttribute("stroke-width", "2.5"));
    const labels = Array.from(group.querySelectorAll(":scope > text.ped_label")).filter((label) => {
      if (label.textContent) return true;
      label.remove();
      return false;
    });
    labels.forEach((label, i) => {
      label.setAttribute("x", "0");
      label.setAttribute("y", String(SYMBOL / 2 + 24 + i * 22));
      label.setAttribute("text-anchor", "middle");
      if (i > 0) label.setAttribute("font-weight", "500");
    });
  });

  const box = diagram.getBBox();
  const pad = 28;
  const width = box.width + pad * 2;
  const height = box.height + pad * 2;
  svg.setAttribute("viewBox", `${box.x - pad} ${box.y - pad} ${width} ${height}`);
  return { width, height };
}

export default function PedigreeCanvas({ dataset }: PedigreeProps) {
  const [jqueryReady, setJqueryReady] = useState(false);
  const [d3Ready, setD3Ready] = useState(false);
  const [pedigreeReady, setPedigreeReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [available, setAvailable] = useState(0);
  const [manualScale, setManualScale] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const needsCentering = useRef(false);

  useEffect(() => {
    if (document.querySelector(`link[href="${PEDIGREE_CSS}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = PEDIGREE_CSS;
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => setAvailable(container.clientWidth - 24));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!jqueryReady || !d3Ready || !pedigreeReady) return;
    if (!dataset || dataset.length === 0) return;

    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";

    try {
      setError(null);
      buildPedigree({
        targetDiv: "pedigree_canvas",
        btn_target: "pedigree_history",
        width: Math.max(360, dataset.length * 70),
        height: countGenerations(dataset) * ROW_HEIGHT + SYMBOL,
        symbol_size: SYMBOL,
        store_type: "array",
        edit: false,
        showWidgets: false,
        dragNode: false,
        zoomSrc: [],
        labels: ["name_label", "age_label"],
        font_size: "17px",
        font_family: "Malgun Gothic, Noto Sans KR, sans-serif",
        font_weight: 700,
        diseases: DISEASES,
        dataset: toPedigreeDataset(dataset)
      });
      needsCentering.current = true;
      setSize(styleDiagram(container));
      setManualScale(null);
    } catch (err) {
      console.error("Pedigree 렌더링 에러:", err);
      setError("가계도를 그리지 못했습니다. ‘가계도 다시 그리기’를 눌러 주세요.");
    }
  }, [dataset, jqueryReady, d3Ready, pedigreeReady]);

  const fitScale = size && available > 0 ? Math.max(MIN_SCALE, Math.min(1.2, available / size.width)) : 1;
  // Start readable; very wide trees scroll sideways until the user asks to fit.
  const scale = manualScale ?? Math.max(fitScale, 0.8);

  useEffect(() => {
    const container = containerRef.current;
    const svg = container?.querySelector("svg");
    if (!container || !svg || !size) return;
    svg.setAttribute("width", String(Math.floor(size.width * scale)));
    svg.setAttribute("height", String(Math.floor(size.height * scale)));

    // On a wide tree, open the view around the person being interviewed.
    if (needsCentering.current && available > 0) {
      needsCentering.current = false;
      const self = svg.querySelector("clipPath#proband")?.parentElement;
      if (self && container.scrollWidth > container.clientWidth) {
        const target = self.getBoundingClientRect();
        const view = container.getBoundingClientRect();
        container.scrollLeft += target.left + target.width / 2 - (view.left + view.width / 2);
      }
    }
  }, [size, scale, available]);

  const zoomBy = useCallback(
    (delta: number) => setManualScale(Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale + delta))),
    [scale]
  );

  const loading = !jqueryReady || !d3Ready || !pedigreeReady;

  return (
    <div className="space-y-3">
      <Script src={JQUERY_JS} strategy="afterInteractive" onReady={() => setJqueryReady(true)} />
      {jqueryReady ? <Script src={D3_JS} strategy="afterInteractive" onReady={() => setD3Ready(true)} /> : null}
      {jqueryReady && d3Ready ? (
        <Script
          src={PEDIGREE_JS}
          strategy="afterInteractive"
          onReady={() => setPedigreeReady(true)}
          onError={() => setError("가계도 화면을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.")}
        />
      ) : null}
      <div id="pedigree_history" hidden />

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="가계도 크기 조절">
        <button type="button" className="btn-neutral btn-sm" disabled={scale <= MIN_SCALE} onClick={() => zoomBy(-0.2)}>
          <span aria-hidden="true">−</span> 축소
        </button>
        <span className="min-w-[3.5rem] text-center font-bold tabular-nums" aria-live="polite">
          {Math.round(scale * 100)}%
        </span>
        <button type="button" className="btn-neutral btn-sm" disabled={scale >= MAX_SCALE} onClick={() => zoomBy(0.2)}>
          <span aria-hidden="true">+</span> 확대
        </button>
        <button type="button" className="btn-neutral btn-sm" onClick={() => setManualScale(fitScale)}>
          화면에 맞추기
        </button>
      </div>

      {loading && !error ? <p className="py-2 text-[#4a5565]">가계도를 준비하고 있습니다...</p> : null}
      {error ? (
        <p className="rounded-xl bg-[#fdecea] p-3 font-bold text-[#b42318]" role="alert">
          {error}
        </p>
      ) : null}
      <div
        id="pedigree_canvas"
        ref={containerRef}
        tabIndex={0}
        aria-label="가계도 그림"
        className="min-h-[18rem] rounded-xl border-2 border-[#d5dbe3] bg-white p-2"
      />

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.9rem] text-[#3a4452]" aria-label="가계도 보는 법">
        <li className="flex items-center gap-2">
          <svg width="20" height="20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" fill="#fff" stroke="#111827" strokeWidth="2.5" /></svg>
          남자
        </li>
        <li className="flex items-center gap-2">
          <svg width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#fff" stroke="#111827" strokeWidth="2.5" /></svg>
          여자
        </li>
        <li className="flex items-center gap-2">
          <svg width="20" height="20" aria-hidden="true"><rect x="3" y="3" width="14" height="14" fill="#fff" stroke="#111827" strokeWidth="2" /><line x1="1" y1="19" x2="19" y2="1" stroke="#111827" strokeWidth="2.5" /></svg>
          사망
        </li>
        <li className="flex items-center gap-2">
          <svg width="20" height="20" aria-hidden="true"><path d="M3 17L16 4M8 4h8v8" fill="none" stroke="#111827" strokeWidth="2.5" /></svg>
          본인
        </li>
      </ul>
      <p className="text-[0.9rem] text-[#4a5565]">
        색이 칠해진 칸은 질환이 있는 가족이고, 이름이 없는 칸은 자녀를 연결하기 위해 표시한 배우자입니다.
      </p>
    </div>
  );
}
