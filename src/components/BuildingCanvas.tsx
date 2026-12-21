"use client";

import React, { useEffect, useRef } from "react";
import { TimeStepData } from "@/lib/physics/methods";

interface BuildingCanvasProps {
  frames: TimeStepData[];
  currentIndex: number;
  tmdEnabled: boolean;
  safeLimit: number;
  floors: number;
}

export default function BuildingCanvas({
  frames,
  currentIndex,
  tmdEnabled,
  safeLimit,
  floors,
}: BuildingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    ctx.fillStyle = "#F3EAD5";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#DFD7C1";
    ctx.lineWidth = 1;
    const gridStep = 24;
    for (let gx = 0; gx < w; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const frame = frames[currentIndex] ?? frames[0];
    if (!frame) return;

    const maxPeak = Math.max(
      ...frames.map((f) =>
        Math.max(...f.displacementsNoTmd.map((v) => Math.abs(v)))
      ),
      safeLimit,
      0.01
    );

    const visualScale = Math.min(75, (w * 0.24) / maxPeak);
    const groundShift = frame.groundAcc * 2.5;
    const centerX = w * 0.5 + groundShift;
    const baseY = h - 54;
    const topMargin = 72;
    // Keep each story close to a real-world height; more floors must make the
    // building taller instead of squeezing the same total height into more rows.
    const storyHeight = Math.min(46, (baseY - topMargin) / floors);
    const bldgWidth = Math.min(184, w * 0.4);
    const sideDepth = Math.min(15, bldgWidth * 0.1);

    ctx.fillStyle = "#C5CBA3";
    ctx.fillRect(centerX - bldgWidth * 0.85, baseY, bldgWidth * 1.7, 16);
    ctx.strokeStyle = "#7D715F";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(centerX - bldgWidth * 0.85, baseY, bldgWidth * 1.7, 16);

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#AAA38D";
    ctx.beginPath();
    ctx.moveTo(w * 0.5, baseY);
    ctx.lineTo(w * 0.5, topMargin - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    const disps = tmdEnabled
      ? frame.displacementsWithTmd
      : frame.displacementsNoTmd;

    let prevCenterX = centerX;
    let prevY = baseY;

    for (let i = 0; i < floors; i++) {
      const disp = disps[i] ?? 0;
      const prevDisp = i === 0 ? 0 : (disps[i - 1] ?? 0);
      const storyDrift = Math.abs(disp - prevDisp);
      const driftLimit = safeLimit / floors;
      const ratio = storyDrift / Math.max(driftLimit, 1e-6);

      let colColor = "#3F4624";
      if (ratio >= 1.0) colColor = "#8A4738";
      else if (ratio >= 0.65) colColor = "#77653B";

      const currCenterX = centerX + disp * visualScale;
      const currLeftX = currCenterX - bldgWidth / 2;
      const currRightX = currCenterX + bldgWidth / 2;
      const currY = baseY - (i + 1) * storyHeight;
      const prevLeftX = prevCenterX - bldgWidth / 2;
      const prevRightX = prevCenterX + bldgWidth / 2;

      // Shaded return wall gives the model a shallow 3D building profile.
      ctx.fillStyle = "#777C4E";
      ctx.beginPath();
      ctx.moveTo(prevRightX, prevY);
      ctx.lineTo(prevRightX + sideDepth, prevY - 7);
      ctx.lineTo(currRightX + sideDepth, currY - 7);
      ctx.lineTo(currRightX, currY);
      ctx.closePath();
      ctx.fill();

      // Light facade and repeated windows make each level read as a floor.
      ctx.fillStyle = "#E7DFC8";
      ctx.beginPath();
      ctx.moveTo(prevLeftX, prevY);
      ctx.lineTo(prevRightX, prevY);
      ctx.lineTo(currRightX, currY);
      ctx.lineTo(currLeftX, currY);
      ctx.closePath();
      ctx.fill();

      const windowTop = currY + 7;
      const windowBottom = prevY - 6;
      const windowHeight = Math.max(4, windowBottom - windowTop);
      const windowGap = Math.max(5, bldgWidth * 0.035);
      const paneWidth = (bldgWidth - windowGap * 4) / 3;
      for (let pane = 0; pane < 3; pane++) {
        const paneX = currLeftX + windowGap + pane * (paneWidth + windowGap);
        ctx.fillStyle = pane === 1 ? "#AEB88A" : "#C5CBA3";
        ctx.fillRect(paneX, windowTop, paneWidth, windowHeight);
        ctx.strokeStyle = "#3F4624";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(paneX, windowTop, paneWidth, windowHeight);
        ctx.beginPath();
        ctx.moveTo(paneX + paneWidth / 2, windowTop);
        ctx.lineTo(paneX + paneWidth / 2, windowBottom);
        ctx.stroke();
      }

      ctx.strokeStyle = colColor;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(prevLeftX, prevY);
      ctx.lineTo(currLeftX, currY);
      ctx.moveTo(prevRightX, prevY);
      ctx.lineTo(currRightX, currY);
      ctx.stroke();

      // Deep slab edges and their shaded returns add visible architectural depth.
      ctx.fillStyle = "#2F1F18";
      ctx.beginPath();
      ctx.moveTo(currLeftX - 3, currY - 4);
      ctx.lineTo(currRightX + 3, currY - 4);
      ctx.lineTo(currRightX + sideDepth + 2, currY - 11);
      ctx.lineTo(currLeftX + sideDepth - 4, currY - 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#77653B";
      ctx.fillRect(currLeftX - 3, currY - 4, bldgWidth + 6, 5);

      ctx.fillStyle = "#594C3B";
      ctx.font = "11px monospace";
      ctx.fillText(`Lt.${i + 1}`, currRightX + sideDepth + 9, currY + 4);

      prevCenterX = currCenterX;
      prevY = currY;
    }

    if (tmdEnabled) {
      const tmdAbsDisp = frame.tmdDisplacement || 0;
      const roofX = prevCenterX;
      const tmdX = centerX + tmdAbsDisp * visualScale;
      const tmdY = prevY - 22;

      ctx.strokeStyle = "#77653B";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(roofX, prevY - 4);
      ctx.lineTo(tmdX, tmdY);
      ctx.stroke();

      ctx.fillStyle = "#77653B";
      ctx.beginPath();
      ctx.roundRect(tmdX - 16, tmdY - 11, 32, 22, 4);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TMD", tmdX, tmdY + 3);
      ctx.textAlign = "left";
    }

    const roofDisp = Math.abs(disps[floors - 1] ?? 0);
    ctx.fillStyle = "#2F1F18";
    ctx.font = "12px monospace";
    ctx.fillText(`t = ${frame.t.toFixed(2)} s`, 14, 22);
    ctx.fillText(`Simpangan Atap = ${(roofDisp * 100).toFixed(2)} cm`, 14, 40);
  }, [frames, currentIndex, tmdEnabled, safeLimit, floors]);

  return (
    <canvas
      ref={canvasRef}
      className="building-canvas"
      aria-label="Animasi skematik respons simpangan gedung bertingkat"
    />
  );
}
