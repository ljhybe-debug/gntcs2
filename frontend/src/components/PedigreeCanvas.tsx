"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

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
const FA_CSS =
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css";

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
    return node;
  });
}

function buildPedigree(opts: Record<string, unknown>) {
  const pj = window.pedigreejs;
  if (!pj) throw new Error("pedigreejs global is missing");
  if (pj.pedigreejs?.build) return pj.pedigreejs.build(opts);
  if (pj.build) return pj.build(opts);
  throw new Error("pedigreejs.build is not available");
}

function fitSvgToDiagram(container: HTMLElement) {
  const svg = container.querySelector("svg");
  const diagram = container.querySelector("g.diagram");
  if (!svg || !diagram) return;

  const box = (diagram as SVGGraphicsElement).getBBox();
  const pad = 72;
  const x = box.x - pad;
  const y = box.y - pad;
  const width = Math.max(box.width + pad * 2, 640);
  const height = Math.max(box.height + pad * 2, 420);

  svg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
  svg.setAttribute("width", String(Math.ceil(width)));
  svg.setAttribute("height", String(Math.ceil(height)));
  svg.style.maxWidth = "none";
  svg.style.overflow = "visible";
}

export default function PedigreeCanvas({ dataset }: PedigreeProps) {
  const [jqueryReady, setJqueryReady] = useState(false);
  const [d3Ready, setD3Ready] = useState(false);
  const [pedigreeReady, setPedigreeReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ensureLink = (href: string) => {
      if (document.querySelector(`link[href="${href}"]`)) return;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
    };
    ensureLink(FA_CSS);
    ensureLink(PEDIGREE_CSS);
  }, []);

  useEffect(() => {
    if (!jqueryReady || !d3Ready || !pedigreeReady) return;
    if (!dataset || dataset.length === 0) return;

    const container = document.getElementById("pedigree_canvas");
    if (container) container.innerHTML = "";

    try {
      setError(null);
      const people = dataset.length;
      buildPedigree({
        targetDiv: "pedigree_canvas",
        btn_target: "pedigree_history",
        width: Math.max(1100, people * 90),
        height: Math.max(640, people * 48),
        symbol_size: 30,
        store_type: "array",
        edit: false,
        labels: ["age"],
        diseases: DISEASES,
        dataset: toPedigreeDataset(dataset)
      });
      if (container) fitSvgToDiagram(container);
    } catch (err) {
      console.error("Pedigree 렌더링 에러:", err);
      setError(err instanceof Error ? err.message : "Pedigree render failed");
    }
  }, [dataset, jqueryReady, d3Ready, pedigreeReady]);

  const loading = !jqueryReady || !d3Ready || !pedigreeReady;

  return (
    <div className="w-full h-full bg-slate-50 p-4 rounded-xl border border-slate-200">
      <Script
        src={JQUERY_JS}
        strategy="afterInteractive"
        onReady={() => setJqueryReady(true)}
      />
      {jqueryReady ? (
        <Script
          src={D3_JS}
          strategy="afterInteractive"
          onReady={() => setD3Ready(true)}
        />
      ) : null}
      {jqueryReady && d3Ready ? (
        <Script
          src={PEDIGREE_JS}
          strategy="afterInteractive"
          onReady={() => setPedigreeReady(true)}
          onError={() => setError("pedigreejs script failed to load")}
        />
      ) : null}

      <h3 className="text-lg font-bold text-slate-800 mb-2">
        실시간 유전 가계도 (Pedigree Canvas)
      </h3>
      <div id="pedigree_history" className="mb-2 min-h-[1.5rem]" />
      {loading ? (
        <div className="text-sm text-slate-500 py-4">가계도 시각화 모듈 준비 중...</div>
      ) : null}
      {error ? <div className="text-sm text-red-600 py-2">{error}</div> : null}
      <div
        id="pedigree_canvas"
        className="max-h-[75vh] min-h-[380px] overflow-auto border border-slate-100 rounded-lg bg-white p-2"
      />
    </div>
  );
}
