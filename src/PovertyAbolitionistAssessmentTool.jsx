// src/PovertyAbolitionistAssessmentTool.jsx
import React, { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import html2canvas from "html2canvas";

/**
 * PovertyAbolitionistAssessmentTool
 *
 * Layout tuned to resemble a classic "Wheel of Life" layout:
 * - Centered header
 * - Constrained, centered container
 * - Wheel sized & spaced so rim labels match original proportions
 *
 * NOTE: this file is self-contained; drop into src/ and run in your Vite app.
 */

const STORAGE_KEY = "poverty-abolitionist-assessment:v1";

export default function PovertyAbolitionistAssessmentTool() {
  // --- Social Impact defaults (10 items, top-left half -> clockwise) ---
  const DEFAULT_LABELS = [
    "Community Service",
    "Charitable Giving",
    "Spending/ Lifestyle Choices",
    "Investments",
    "Banking",
    "Professional Contributions",
    "Housing Equity",
    "Political Advocacy",
    "Education/ Awareness",
    "Social Influence",
  ];

  // UI steps
  const [step, setStep] = useState("setup");
  const [numCategories, setNumCategories] = useState(DEFAULT_LABELS.length);
  const [labels, setLabels] = useState([...DEFAULT_LABELS]);
  const [ratings, setRatings] = useState(Array(DEFAULT_LABELS.length).fill(5));
  const [savedAt, setSavedAt] = useState(null);
  const svgRef = useRef(null);
  const resultsRef = useRef(null);

  // label measurement state
  const [labelCharWidths, setLabelCharWidths] = useState([]);
  const fontSize = 14; // slightly larger fonts for rim labels
  const fontWeight = 700;
  const fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial';

  // load saved (if any)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.labels && parsed.ratings && parsed.numCategories) {
          setNumCategories(parsed.numCategories);
          setLabels(parsed.labels);
          setRatings(parsed.ratings);
          setSavedAt(parsed.savedAt || null);
          setStep("results");
        }
      }
    } catch (e) {
      console.warn("Failed to load saved data:", e);
    }
  }, []);

  // save automatically
  useEffect(() => {
    try {
      const payload = { numCategories, labels, ratings, savedAt: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setSavedAt(payload.savedAt);
    } catch (e) {
      console.warn("Failed to save data:", e);
    }
  }, [numCategories, labels, ratings]);

  // keep arrays sized when numCategories changes
  useEffect(() => {
    setLabels((prev) => {
      const next = prev.slice(0, numCategories);
      while (next.length < numCategories) next.push(`Category ${next.length + 1}`);
      return next;
    });
    setRatings((prev) => {
      const next = prev.slice(0, numCategories);
      while (next.length < numCategories) next.push(5);
      return next;
    });
  }, [numCategories]);

  // measure char widths for curved labels
  useEffect(() => {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    const charWidthsArr = labels.map((lab) => {
      const arr = [];
      for (let ch of lab) {
        const m = ctx.measureText(ch);
        arr.push(m.width || fontSize * 0.6);
      }
      return arr;
    });
    setLabelCharWidths(charWidthsArr);
  }, [labels, fontSize, fontWeight, fontFamily]);

  const handleLabelChange = (idx, value) => {
    setLabels((s) => {
      const next = [...s];
      next[idx] = value;
      return next;
    });
  };

  const handleRatingChange = (idx, value) => {
    setRatings((s) => {
      const next = [...s];
      next[idx] = Number(value);
      return next;
    });
  };

  const average = () => (ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "0.0");

  // --- Layout & geometry tuned for classic wheel proportions ---
  // SVG viewport sizing (keeps layout stable regardless of screen)
  const width = 760;
  const height = 760;
  const cx = width / 2;
  const cy = height / 2;

  // maxRadius controls the visual size of the wheel inside the svg.
  // tuned to match classic Wheel of Life spacing (not full-bleed)
  const maxRadius = Math.min(width, height) * 0.35; // tuned down for proper rim spacing

  const levels = 10; // 10-grid
  const ringGapPx = 1.6; // gap between annulus rings
  const gapAngle = 0.028; // small angular gap between wedges

  function polarToCartesian(centerX, centerY, radius, angleRadians) {
    return {
      x: centerX + radius * Math.cos(angleRadians),
      y: centerY + radius * Math.sin(angleRadians),
    };
  }

  // build annular wedge path (with tiny angular gaps)
  function annulusSlicePath(innerR, outerR, startAngle, endAngle) {
    const start = startAngle + gapAngle / 2;
    const end = endAngle - gapAngle / 2;
    if (outerR <= innerR) return "";
    const outerStart = polarToCartesian(cx, cy, outerR, start);
    const outerEnd = polarToCartesian(cx, cy, outerR, end);
    const innerEnd = polarToCartesian(cx, cy, innerR, end);
    const innerStart = polarToCartesian(cx, cy, innerR, start);
    const largeArc = Math.abs(end - start) > Math.PI ? 1 : 0;
    return [
      `M ${outerStart.x} ${outerStart.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
      `L ${innerEnd.x} ${innerEnd.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
      "Z",
    ].join(" ");
  }

  // produces paths for the rating value (integer + fractional)
  function annulusPathsForCategory(index, value) {
    const paths = [];
    const unit = maxRadius / levels;
    const levelHeight = Math.max(0, unit - ringGapPx);
    const startAngleFull = (2 * Math.PI * index) / ratings.length + Math.PI; // index 0 at 9 o'clock
    const endAngleFull = (2 * Math.PI * (index + 1)) / ratings.length + Math.PI;
    for (let lvl = 1; lvl <= Math.floor(value); lvl++) {
      const innerR = (lvl - 1) * unit;
      const outerR = innerR + levelHeight;
      paths.push(annulusSlicePath(innerR, outerR, startAngleFull, endAngleFull));
    }
    const fractional = value - Math.floor(value);
    if (fractional > 0 && Math.floor(value) < levels) {
      const lvl = Math.floor(value) + 1;
      const innerR = (lvl - 1) * unit;
      const outerR = innerR + levelHeight * fractional;
      paths.push(annulusSlicePath(innerR, outerR, startAngleFull, endAngleFull));
    }
    return paths;
  }

  // preview path generator with scaled preview radius
  function previewAnnulusSlicePath(innerR, outerR, startAngle, endAngle, previewRadius) {
    const start = startAngle + gapAngle / 2;
    const end = endAngle - gapAngle / 2;
    if (outerR <= innerR) return "";
    const outerStart = polarToCartesian(0, 0, outerR, start);
    const outerEnd = polarToCartesian(0, 0, outerR, end);
    const innerEnd = polarToCartesian(0, 0, innerR, end);
    const innerStart = polarToCartesian(0, 0, innerR, start);
    const largeArc = Math.abs(end - start) > Math.PI ? 1 : 0;
    return [
      `M ${outerStart.x} ${outerStart.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
      `L ${innerEnd.x} ${innerEnd.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
      "Z",
    ].join(" ");
  }

  function previewPathsForCategory(index, value, previewMaxRadius = 140) {
    const paths = [];
    const unit = previewMaxRadius / levels;
    const levelHeight = Math.max(0, unit - (ringGapPx * (previewMaxRadius / maxRadius)));
    const startAngleFull = (2 * Math.PI * index) / ratings.length + Math.PI;
    const endAngleFull = (2 * Math.PI * (index + 1)) / ratings.length + Math.PI;
    for (let lvl = 1; lvl <= Math.floor(value); lvl++) {
      const innerR = (lvl - 1) * unit;
      const outerR = innerR + levelHeight;
      paths.push(previewAnnulusSlicePath(innerR, outerR, startAngleFull, endAngleFull, previewMaxRadius));
    }
    const fractional = value - Math.floor(value);
    if (fractional > 0 && Math.floor(value) < levels) {
      const lvl = Math.floor(value) + 1;
      const innerR = (lvl - 1) * unit;
      const outerR = innerR + levelHeight * fractional;
      paths.push(previewAnnulusSlicePath(innerR, outerR, startAngleFull, endAngleFull, previewMaxRadius));
    }
    return paths;
  }

  // color wheel for categories
  function colorForIndex(i) {
    const hue = Math.round((320 - (320 * i) / Math.max(1, ratings.length)) % 360);
    return `hsl(${hue} 68% 48%)`;
  }

  // exports
  function downloadSVG() {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "poverty-abolitionist-assessment.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const header = ["Category", "Rating"];
    const rows = labels.map((lab, i) => [lab, String(ratings[i])]);
    const avgRow = ["Average", average()];
    const tsRow = ["ExportedAt", new Date().toISOString()];
    const csv = [header, ...rows, [], avgRow, tsRow].map((r) => r.join(",")).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `poverty-abolitionist-assessment-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function exportPNG() {
    if (!resultsRef.current) return;
    try {
      const canvas = await html2canvas(resultsRef.current, { backgroundColor: null, scale: 2 });
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `poverty-abolitionist-assessment-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      console.error("Failed to export PNG:", e);
      alert("PNG export failed — check the console for details.");
    }
  }

  function clearSavedData() {
    localStorage.removeItem(STORAGE_KEY);
    setNumCategories(DEFAULT_LABELS.length);
    setLabels([...DEFAULT_LABELS]);
    setRatings(Array(DEFAULT_LABELS.length).fill(5));
    setSavedAt(null);
    setStep("setup");
  }

  // --- curved labels drawing logic ---
  // base radius for rim labels — tuned for even spacing relative to wheel
  const baseLabelRadius = maxRadius + 44; // tuned inward/outward for classic look

  // small set of labels that previously needed a tiny inward nudge — keep them aligned
  const inwardNudgeCategories = new Set([
    "Education/Awareness",
    "Social Influence",
    "Community Service",
    "Charitable Giving",
  ]);

  function renderCurvedLabelChars(label, i) {
    const charsOrig = Array.from(label);
    const charWidthsOrig = labelCharWidths[i] || charsOrig.map(() => fontSize * 0.6);

    // wedge angles (index 0 anchored at 9 o'clock using + Math.PI)
    const startAngleFull = (2 * Math.PI * i) / labels.length + Math.PI;
    const endAngleFull = (2 * Math.PI * (i + 1)) / labels.length + Math.PI;
    const startAngle = startAngleFull + gapAngle / 2;
    const endAngle = endAngleFull - gapAngle / 2;
    const midAngle = (startAngle + endAngle) / 2;

    // left side detection for tiny radius nudge
    let deg = (midAngle * 180) / Math.PI;
    deg = ((deg % 360) + 360) % 360;
    const leftSide = deg > 90 && deg < 270;

    // compute label radius, with small adjustments for specific categories that needed to align
    const labelName = label;
    const nudge = inwardNudgeCategories.has(labelName) ? -6 : 0; // bring these slightly closer
    const labelRadius = baseLabelRadius + (leftSide ? 6 : 0) + nudge;

    // Prepare two orientation candidates (normal vs reversed) and pick the one with fewer upside-down glyphs
    function evaluateOption(reverseFlag) {
      const chars = reverseFlag ? [...charsOrig].reverse() : charsOrig;
      const widths = reverseFlag ? [...charWidthsOrig].reverse() : charWidthsOrig;
      const totalWidth = widths.reduce((a, b) => a + b, 0);
      const requiredAngle = totalWidth / labelRadius;
      const startAngleForText = midAngle - requiredAngle / 2;
      let upsideDownCount = 0;
      let acc = 0;
      for (let j = 0; j < chars.length; j++) {
        const w = widths[j];
        const charCenterOffset = acc + w / 2;
        const charAngle = startAngleForText + charCenterOffset / labelRadius;
        let rot = (charAngle * 180) / Math.PI + 90;
        if (reverseFlag) rot -= 180;
        rot = ((rot % 360) + 360) % 360;
        if (rot > 90 && rot < 270) upsideDownCount++;
        acc += w;
      }
      return { upsideDownCount, startAngleForText, chars, widths };
    }

    const normalEval = evaluateOption(false);
    const reversedEval = evaluateOption(true);
    const useReversed = reversedEval.upsideDownCount < normalEval.upsideDownCount;
    const chosen = useReversed ? reversedEval : normalEval;

    // render each character positioned on the arc
    const elements = [];
    let acc = 0;
    for (let j = 0; j < chosen.chars.length; j++) {
      const w = chosen.widths[j];
      const charCenterOffset = acc + w / 2;
      const charAngle = chosen.startAngleForText + charCenterOffset / labelRadius;
      const p = polarToCartesian(cx, cy, labelRadius, charAngle);
      let rot = (charAngle * 180) / Math.PI + 90;
      if (useReversed) rot -= 180;
      rot = ((rot % 360) + 360) % 360;
      if (rot > 90 && rot < 270) rot = (rot + 180) % 360;
      elements.push(
        <text
          key={`lab-${i}-ch-${j}`}
          x={p.x}
          y={p.y}
          transform={`rotate(${rot} ${p.x} ${p.y})`}
          textAnchor="middle"
          alignmentBaseline="middle"
          fontSize={fontSize}
          style={{ fontWeight, fontFamily }}
          fill="#07102a"
        >
          {chosen.chars[j]}
        </text>
      );
      acc += w;
    }

    return <g key={`lab-group-${i}`}>{elements}</g>;
  }

  // small preview color picker (keeps same palette)
  function previewColor(i) {
    return colorForIndex(i);
  }

  // UI render
  return (
    <div style={{ maxWidth: 980, margin: "20px auto", padding: 20 }}>
      {/* centered title like original */}
      <motion.h1
        style={{
          textAlign: "center",
          fontSize: 34,
          margin: "8px 0 18px 0",
          letterSpacing: 1.5,
          color: "#0b2540",
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        POVERTY ABOLITIONIST ASSESSMENT TOOL
      </motion.h1>

      {/* main content: left = wheel, right = controls */}
      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", justifyContent: "center" }}>
        {/* Wheel panel */}
        <div
          style={{
            background: "#fff",
            padding: 14,
            borderRadius: 10,
            boxShadow: "0 6px 20px rgba(11,18,37,0.06)",
            flex: "0 0 760px",
          }}
          ref={resultsRef}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            ref={svgRef}
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            style={{ display: "block", margin: "0 auto", background: "#ffffff" }}
          >
            {/* outer grid - concentric circles */}
            {Array.from({ length: levels }, (_, lvl) => {
              const r = ((lvl + 1) / levels) * maxRadius;
              return <circle key={lvl} cx={cx} cy={cy} r={r} fill="none" stroke="#eef4f8" strokeWidth={1.6} />;
            })}

            {/* axes (thin) */}
            {Array.from({ length: ratings.length }, (_, i) => {
              const angle = (Math.PI * 2 * i) / ratings.length + Math.PI;
              const x = cx + Math.cos(angle) * maxRadius;
              const y = cy + Math.sin(angle) * maxRadius;
              return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#e6eef6" strokeWidth={1.6} />;
            })}

            {/* annulus filled wedges */}
            {ratings.map((v, i) => {
              const paths = annulusPathsForCategory(i, v);
              return paths.map((d, idx) =>
                d ? (
                  <path
                    key={`${i}-${idx}`}
                    d={d}
                    fill={colorForIndex(i)}
                    opacity={0.98}
                    stroke="#ffffff"
                    strokeWidth={0.95}
                  />
                ) : null
              );
            })}

            {/* curved rim labels */}
            {labels.map((lab, i) => renderCurvedLabelChars(lab, i))}
          </svg>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
            <div style={{ fontSize: 14, color: "#0b2540" }}>Average: <strong>{average()}</strong> / 10</div>

            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={downloadSVG} style={{ background: "#0b60a7", color: "#fff", padding: "8px 10px", borderRadius: 8 }}>Download SVG</button>
              <button onClick={exportPNG} style={{ background: "#0b60a7", color: "#fff", padding: "8px 10px", borderRadius: 8 }}>Export PNG</button>
              <button onClick={() => setStep("assess")} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #e6eef6" }}>Edit scores</button>
            </div>
          </div>
        </div>

        {/* Controls / Sliders */}
        <div style={{ width: 300, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ background: "#fff", padding: 12, borderRadius: 10, boxShadow: "0 6px 20px rgba(11,18,37,0.04)" }}>
            <h3 style={{ margin: 0, fontWeight: 700 }}>Sliders</h3>
            <div style={{ marginTop: 8, maxHeight: 440, overflow: "auto", paddingRight: 8 }}>
              {labels.map((label, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 120, fontSize: 13 }}>{label}</div>
                  <input type="range" min={0} max={10} step={1} value={ratings[i]} onChange={(e) => handleRatingChange(i, e.target.value)} style={{ flex: 1 }} />
                  <div style={{ width: 30, textAlign: "center", fontWeight: 700 }}>{ratings[i]}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button onClick={() => setRatings(Array(ratings.length).fill(5))} style={{ flex: 1, padding: 8, borderRadius: 8 }}>Reset</button>
              <button onClick={() => setStep("labels")} style={{ flex: 1, padding: 8, borderRadius: 8 }}>Edit labels</button>
            </div>
          </div>

          <div style={{ background: "#fff", padding: 12, borderRadius: 10, boxShadow: "0 6px 20px rgba(11,18,37,0.04)" }}>
            <h3 style={{ margin: 0, fontWeight: 700 }}>Export / Save</h3>
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              <button onClick={exportCSV} style={{ padding: 8, borderRadius: 8 }}>Export CSV</button>
              <button onClick={() => { alert(JSON.stringify({ labels, ratings, savedAt }, null, 2)); }} style={{ padding: 8, borderRadius: 8 }}>Show saved JSON</button>
              <button onClick={clearSavedData} style={{ padding: 8, borderRadius: 8, color: "#bf1e2e" }}>Clear saved data</button>
            </div>
          </div>

          <div style={{ fontSize: 12, color: "#475569" }}>
            Tips: Focus first on categories with low scores. Re-assess monthly to track progress.
          </div>
        </div>
      </div>

      {/* Setup/Labels/Assess controls (hidden if not needed) */}
      {step !== "results" && (
        <div style={{ marginTop: 18 }}>
          {step === "setup" && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span>Categories</span>
                <input type="range" min={3} max={12} value={numCategories} onChange={(e) => setNumCategories(Number(e.target.value))} />
                <strong>{numCategories}</strong>
              </label>
              <button onClick={() => setStep("labels")} style={{ padding: 8, borderRadius: 8, background: "#0b60a7", color: "#fff" }}>Name categories</button>
            </div>
          )}

          {step === "labels" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {Array.from({ length: numCategories }, (_, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ fontSize: 13 }}>Category {i + 1}</label>
                  <input value={labels[i] || ""} onChange={(e) => handleLabelChange(i, e.target.value)} style={{ padding: 8, borderRadius: 6 }} />
                </div>
              ))}
              <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
                <button onClick={() => setStep("assess")} style={{ padding: 8, borderRadius: 8, background: "#0b60a7", color: "#fff" }}>Start</button>
                <button onClick={() => setStep("setup")} style={{ padding: 8, borderRadius: 8 }}>Back</button>
              </div>
            </div>
          )}

          {step === "assess" && (
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setStep("results")} style={{ padding: 8, borderRadius: 8, background: "#0b60a7", color: "#fff" }}>See wheel</button>
              <button onClick={() => setStep("labels")} style={{ padding: 8, borderRadius: 8 }}>Edit labels</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
