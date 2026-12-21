"use client";

import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  CriticalFreqResult,
  EigenResult,
  OptimizationResult,
  TimeStepData,
} from "@/lib/physics/methods";

interface ChartsPanelProps {
  frames: TimeStepData[];
  eigen: EigenResult;
  staticData: { forces: number[]; displacements: number[] };
  critical: CriticalFreqResult;
  optimization: OptimizationResult;
  safeLimit: number;
}

function lastVal(arr: number[]): number {
  return arr[arr.length - 1] ?? 0;
}

export default function ChartsPanel({
  frames,
  eigen,
  staticData,
  critical,
  optimization,
  safeLimit,
}: ChartsPanelProps) {
  const [activeTab, setActiveTab] = useState<
    "rk4" | "eigen" | "spl" | "root" | "opt"
  >("rk4");
  const svgRef = useRef<SVGSVGElement | null>(null);

  const exportCsv = () => {
    const headers = [
      "waktu_s",
      "percepatan_tanah_ms2",
      "simpangan_atap_tanpa_TMD_m",
      "simpangan_atap_dengan_TMD_m",
      "simpangan_massa_TMD_m",
      "massa_TMD_kg",
      "kekakuan_TMD_N_m",
      "redaman_TMD_Ns_m",
    ];
    const rows = frames.map((f) => {
      const topNo = lastVal(f.displacementsNoTmd);
      const topWith = lastVal(f.displacementsWithTmd);
      return [
        f.t.toFixed(4),
        f.groundAcc.toFixed(5),
        topNo.toFixed(6),
        topWith.toFixed(6),
        f.tmdDisplacement.toFixed(6),
        optimization.optimalMd.toFixed(4),
        optimization.optimalKd.toFixed(4),
        optimization.optimalCd.toFixed(4),
      ].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hasil_simulasi_pjbl_fi3103.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadChartPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const img = new Image();
    const svgBlob = new Blob([svgStr], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1400;
      canvas.height = 760;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `grafik_${activeTab}_fi3103.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const W = 700;
  const H = 380;
  const padL = 62;
  const padR = 24;
  const padT = 28;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const renderRk4Svg = () => {
    const maxT = frames[frames.length - 1]?.t ?? 1;
    const allVals = frames.flatMap((f) => [
      Math.abs(lastVal(f.displacementsNoTmd)),
      Math.abs(lastVal(f.displacementsWithTmd)),
    ]);
    const maxY = Math.max(...allVals, safeLimit, 0.01) * 1.15;

    const toX = (t: number) => padL + (t / maxT) * plotW;
    const toY = (val: number) => padT + plotH / 2 - (val / maxY) * (plotH / 2);

    const pathNo = frames
      .map((f, idx) => {
        const yVal = lastVal(f.displacementsNoTmd);
        return `${idx === 0 ? "M" : "L"}${toX(f.t).toFixed(1)},${toY(yVal).toFixed(1)}`;
      })
      .join(" ");

    const pathWith = frames
      .map((f, idx) => {
        const yVal = lastVal(f.displacementsWithTmd);
        return `${idx === 0 ? "M" : "L"}${toX(f.t).toFixed(1)},${toY(yVal).toFixed(1)}`;
      })
      .join(" ");

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg border border-[#DCD6CC] bg-white"
      >
        <line
          x1={padL}
          y1={padT + plotH / 2}
          x2={padL + plotW}
          y2={padT + plotH / 2}
          stroke="#C5CBA3"
        />
        <line
          x1={padL}
          y1={toY(safeLimit)}
          x2={padL + plotW}
          y2={toY(safeLimit)}
          stroke="#8A4738"
          strokeDasharray="5 4"
        />
        <line
          x1={padL}
          y1={toY(-safeLimit)}
          x2={padL + plotW}
          y2={toY(-safeLimit)}
          stroke="#8A4738"
          strokeDasharray="5 4"
        />
        <path d={pathNo} fill="none" stroke="#7D715F" strokeWidth="1.6" />
        <path d={pathWith} fill="none" stroke="#3F4624" strokeWidth="2.1" />
        <text x={padL + 10} y={20} fontSize="12" fill="#1C1917" fontWeight="bold">
          Riwayat Simpangan Lantai Puncak x(t) — PDB Runge-Kutta Orde 4
        </text>
        <text x={W / 2} y={H - 10} fontSize="11" fill="#57534E" textAnchor="middle">
          Waktu t (detik)
        </text>
        <text
          x={16}
          y={H / 2}
          fontSize="11"
          fill="#57534E"
          textAnchor="middle"
          transform={`rotate(-90 16 ${H / 2})`}
        >
          Simpangan (m)
        </text>
        <rect x={W - 210} y={34} width="12" height="3" fill="#7D715F" />
        <text x={W - 192} y={39} fontSize="11" fill="#594C3B">
          Tanpa TMD
        </text>
        <rect x={W - 210} y={50} width="12" height="3" fill="#3F4624" />
        <text x={W - 192} y={55} fontSize="11" fill="#3F4624">
          Dengan TMD Optimal
        </text>
      </svg>
    );
  };

  const renderEigenSvg = () => {
    const n = eigen.modeShapes[0]?.length ?? 1;
    const colors = ["#3F4624", "#2F1F18", "#7C8350"];
    const toX = (amp: number) => padL + plotW / 2 + amp * (plotW * 0.36);
    const toY = (floorIdx: number) =>
      padT + plotH - ((floorIdx + 1) / n) * (plotH * 0.88);

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg border border-[#DCD6CC] bg-white"
      >
        <line
          x1={padL + plotW / 2}
          y1={padT}
          x2={padL + plotW / 2}
          y2={padT + plotH}
          stroke="#94A3B8"
          strokeDasharray="4 4"
        />
        {eigen.modeShapes.slice(0, 3).map((vec, mIdx) => {
          const pts: [number, number][] = [
            [toX(0), padT + plotH],
            ...vec.map((v, fIdx): [number, number] => [toX(v), toY(fIdx)]),
          ];
          const d = pts
            .map(
              ([px, py], i) =>
                `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`
            )
            .join(" ");
          const strokeColor = colors[mIdx] ?? "#3F4624";
          return (
            <g key={mIdx}>
              <path d={d} fill="none" stroke={strokeColor} strokeWidth="2.4" />
              {pts.slice(1).map(([px, py], fIdx) => (
                <circle key={fIdx} cx={px} cy={py} r="4" fill={strokeColor} />
              ))}
            </g>
          );
        })}
        <text x={padL + 10} y={20} fontSize="12" fill="#1C1917" fontWeight="bold">
          Pola Ragam Getar (Mode Shapes) — Persoalan Eigen Jacobi
        </text>
        <text x={W / 2} y={H - 10} fontSize="11" fill="#57534E" textAnchor="middle">
          Amplitudo Ternormalisasi
        </text>
      </svg>
    );
  };

  const renderRootSvg = () => {
    const maxW = critical.sweep[critical.sweep.length - 1]?.omega ?? 10;
    const maxA = Math.max(
      ...critical.sweep.map((s) => s.amplitude),
      safeLimit * 1.4,
      0.05
    );
    const toX = (w: number) => padL + (w / maxW) * plotW;
    const toY = (a: number) =>
      padT + plotH - (Math.min(a, maxA) / maxA) * plotH;

    const d = critical.sweep
      .map(
        (s, i) =>
          `${i === 0 ? "M" : "L"}${toX(s.omega).toFixed(1)},${toY(s.amplitude).toFixed(1)}`
      )
      .join(" ");

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg border border-[#DCD6CC] bg-white"
      >
        <line
          x1={padL}
          y1={toY(safeLimit)}
          x2={padL + plotW}
          y2={toY(safeLimit)}
          stroke="#8A4738"
          strokeDasharray="5 4"
        />
        <path d={d} fill="none" stroke="#1C1917" strokeWidth="2.2" />
        {critical.criticalOmega !== null && (
          <circle
            cx={toX(critical.criticalOmega)}
            cy={toY(safeLimit)}
            r="5.5"
            fill="#8A4738"
          />
        )}
        <text x={padL + 10} y={20} fontSize="12" fill="#1C1917" fontWeight="bold">
          Spektrum Amplitudo X(ω) & Titik Kritis — Newton-Raphson
        </text>
        <text x={W / 2} y={H - 10} fontSize="11" fill="#57534E" textAnchor="middle">
          Frekuensi Eksitasi ω (rad/s)
        </text>
      </svg>
    );
  };

  const renderOptSvg = () => {
    const hist = optimization.history;
    const maxIter = Math.max(hist.length, 1);
    const vals = hist.map((h) => h.peakDisplacement);
    const minY = Math.min(...vals, 0) * 0.92;
    const maxY = Math.max(...vals, 0.01) * 1.05;
    const spanY = Math.max(maxY - minY, 1e-6);

    const toX = (idx: number) => padL + ((idx + 1) / maxIter) * plotW;
    const toY = (val: number) => padT + plotH - ((val - minY) / spanY) * plotH;

    const d = hist
      .map(
        (h, i) =>
          `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(h.peakDisplacement).toFixed(1)}`
      )
      .join(" ");

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg border border-[#DCD6CC] bg-white"
      >
        <path d={d} fill="none" stroke="#77653B" strokeWidth="2.2" />
        {hist.map((h, i) => (
          <circle
            key={i}
            cx={toX(i)}
            cy={toY(h.peakDisplacement)}
            r="3"
            fill="#77653B"
          />
        ))}
        <text x={padL + 10} y={20} fontSize="12" fill="#1C1917" fontWeight="bold">
          Kurva Konvergensi Optimasi TMD — Golden Section Search
        </text>
        <text x={W / 2} y={H - 10} fontSize="11" fill="#57534E" textAnchor="middle">
          Iterasi Evaluasi
        </text>
      </svg>
    );
  };

  const tabs: { id: "rk4" | "eigen" | "spl" | "root" | "opt"; label: string }[] = [
    { id: "rk4", label: "1. PDB RK4 (Waktu)" },
    { id: "eigen", label: "2. Eigen (Mode Shapes)" },
    { id: "spl", label: "3. SPL Gauss (Statis)" },
    { id: "root", label: "4. Newton-Raphson" },
    { id: "opt", label: "5. Optimasi TMD" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="analysis-tabs flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <motion.button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              type="button"
              aria-pressed={activeTab === tab.id}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              className={`analysis-tab ${activeTab === tab.id ? "is-active" : ""}`}
            >
              <span className="tab-index">{tab.label.slice(0, 1)}</span>
              {tab.label.slice(3)}
            </motion.button>
          ))}
        </div>

        <div className="chart-actions flex gap-2">
          {activeTab !== "spl" && (
            <button
              type="button"
              onClick={downloadChartPng}
              className="action-button action-outline"
            >
              <span aria-hidden="true">↗</span> Grafik PNG
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="action-button action-solid"
          >
            <span aria-hidden="true">↓</span> Ekspor CSV
          </button>
        </div>
      </div>

      {activeTab === "rk4" && renderRk4Svg()}

      {activeTab === "eigen" && (
        <div className="space-y-3">
          {renderEigenSvg()}
          <table className="w-full border-collapse rounded-lg border border-[#DCD6CC] bg-white text-xs">
            <thead>
              <tr className="bg-[#EFECE6] text-left text-[#1C1917]">
                <th className="border-b border-[#DCD6CC] p-2">Mode</th>
                <th className="border-b border-[#DCD6CC] p-2">ω (rad/s)</th>
                <th className="border-b border-[#DCD6CC] p-2">Frekuensi f (Hz)</th>
                <th className="border-b border-[#DCD6CC] p-2">Periode T (s)</th>
              </tr>
            </thead>
            <tbody>
              {eigen.frequenciesRad.map((w, i) => (
                <tr key={i} className="border-b border-[#EFECE6]">
                  <td className="p-2 font-medium">Ragam {i + 1}</td>
                  <td className="p-2 font-mono">{w.toFixed(4)}</td>
                  <td className="p-2 font-mono">
                    {(eigen.frequenciesHz[i] ?? 0).toFixed(4)}
                  </td>
                  <td className="p-2 font-mono">
                    {(eigen.periods[i] ?? 0).toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "spl" && (
        <table className="w-full border-collapse rounded-lg border border-[#DCD6CC] bg-white text-xs">
          <thead>
            <tr className="bg-[#EFECE6] text-left text-[#1C1917]">
              <th className="border-b border-[#DCD6CC] p-2">Lantai</th>
              <th className="border-b border-[#DCD6CC] p-2">Gaya Lateral Statis F (N)</th>
              <th className="border-b border-[#DCD6CC] p-2">Pergeseran Statis u (cm)</th>
            </tr>
          </thead>
          <tbody>
            {staticData.forces.map((f, i) => (
              <tr key={i} className="border-b border-[#EFECE6]">
                <td className="p-2 font-medium">Lantai {i + 1}</td>
                <td className="p-2 font-mono">{f.toFixed(2)}</td>
                <td className="p-2 font-mono">
                  {((staticData.displacements[i] ?? 0) * 100).toFixed(4)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {activeTab === "root" && (
        <div className="space-y-3">
          {renderRootSvg()}
          <div className="rounded-lg border border-[#DCD6CC] bg-white p-3 text-xs">
            <p className="font-medium text-[#1C1917]">
              Hasil Newton-Raphson:{" "}
              {critical.criticalOmega !== null
                ? `ω kritis = ${critical.criticalOmega.toFixed(4)} rad/s (${(critical.criticalHz ?? 0).toFixed(4)} Hz)`
                : "Amplitudo masih di bawah batas aman di seluruh spektrum uji"}
            </p>
          </div>
        </div>
      )}

      {activeTab === "opt" && (
        <div className="space-y-3">
          {renderOptSvg()}
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#DCD6CC] bg-white p-3 text-xs">
            <div>
              <span className="text-[#57534E]">Massa TMD (md)</span>
              <p className="font-mono text-sm font-semibold">
                {optimization.optimalMd.toFixed(1)} kg
              </p>
            </div>
            <div>
              <span className="text-[#57534E]">Kekakuan Pegas (kd)</span>
              <p className="font-mono text-sm font-semibold">
                {optimization.optimalKd.toFixed(1)} N/m
              </p>
            </div>
            <div>
              <span className="text-[#57534E]">Redaman (cd)</span>
              <p className="font-mono text-sm font-semibold">
                {optimization.optimalCd.toFixed(1)} Ns/m
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
