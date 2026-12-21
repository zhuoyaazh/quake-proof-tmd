"use client";

import { useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "motion/react";
import SplitHeading from "@/components/SplitHeading";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const lessons = [
  {
    index: "01",
    label: "BENTUKKAN STRUKTUR",
    title: "Setiap lantai punya massa dan kekakuan.",
    body: "Ubah jumlah lantai, massa, atau kekakuan. Gedung yang lebih berat atau lebih lentur punya respons getar yang berbeda.",
    method: "MODEL · GEDUNG GESER",
  },
  {
    index: "02",
    label: "TEMUKAN IRAMANYA",
    title: "Gedung punya frekuensi alaminya sendiri.",
    body: "Perhitungan eigen memperkirakan frekuensi dan bentuk ragam getar. Inilah irama dasar yang menentukan bagaimana tiap lantai bergerak.",
    method: "METODE · EIGEN JACOBI",
  },
  {
    index: "03",
    label: "UJI RESONANSI",
    title: "Samakan irama, goyangan membesar.",
    body: "Pilih uji resonansi dan bandingkan responsnya. Ketika frekuensi dorongan mendekati frekuensi alami, simpangan model dapat meningkat.",
    method: "METODE · PENCARIAN AKAR",
  },
  {
    index: "04",
    label: "NYALAKAN PEREDAM",
    title: "TMD bergerak untuk melawan goyangan.",
    body: "Massa tambahan di atap dihubungkan dengan pegas dan redaman. Optimasi mencari setelan yang menekan simpangan puncak pada sinyal yang dipilih.",
    method: "METODE · OPTIMASI TMD",
  },
  {
    index: "05",
    label: "BACA HASILNYA",
    title: "Lebih kecil belum tentu sudah aman.",
    body: "Bandingkan puncak simpangan dengan batas yang kamu tetapkan. Peredam bisa membantu, tetapi hasil model tetap harus diperiksa terhadap ambang.",
    method: "METODE · RK4 + SPL",
  },
];

export default function PinnedLearning() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const active = lessons[activeIndex] ?? lessons[0]!;

  useGSAP(
    () => {
      const section = sectionRef.current;
      const display = section?.querySelector<HTMLElement>(".learning-display");
      const steps = gsap.utils.toArray<HTMLElement>(".learning-step");
      if (!section || !display || steps.length === 0 || reduceMotion) return;

      const media = gsap.matchMedia();
      media.add("(min-width: 900px)", () => {
        ScrollTrigger.create({
          trigger: display,
          pin: display,
          start: "top top+=98",
          endTrigger: steps[steps.length - 1],
          end: "bottom bottom",
          pinSpacing: true,
          invalidateOnRefresh: true,
        });

        steps.forEach((step, index) => {
          ScrollTrigger.create({
            trigger: step,
            start: "top center",
            end: "bottom center",
            onEnter: () => {
              setActiveIndex(index);
              gsap.fromTo(display, { y: 10, opacity: 0.72 }, { y: 0, opacity: 1, duration: 0.32, ease: "power2.out" });
            },
            onEnterBack: () => {
              setActiveIndex(index);
              gsap.fromTo(display, { y: -10, opacity: 0.72 }, { y: 0, opacity: 1, duration: 0.32, ease: "power2.out" });
            },
          });
        });
      });

      return () => media.revert();
    },
    { scope: sectionRef, dependencies: [reduceMotion] }
  );

  return (
    <section ref={sectionRef} id="analisis" className="learning-section section-block">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow">02 / MISI BELAJAR</p>
          <SplitHeading className="section-title">Lima langkah memahami getaran.</SplitHeading>
        </div>
        <p className="section-caption">
          Gulir perlahan. Panel di kiri mengikuti tiap tahap simulasi.
        </p>
      </div>

      <div className="learning-layout">
        <div className="learning-display" aria-live="polite">
          <div className="learning-display-top">
            <span>QUAKE / FIELD GUIDE</span>
            <span>{active.index} / 05</span>
          </div>
          <div className="learning-building" aria-hidden="true">
            <span className="learning-ground" />
            {Array.from({ length: 5 }, (_, index) => (
              <span className={`learning-floor floor-${index + 1}`} key={index}>
                <i />
                <b />
                <i />
              </span>
            ))}
            <span className="learning-damper">TMD</span>
          </div>
          <span className="learning-annotation">MODEL / MDOF</span>
          <span className="learning-annotation annotation-right">FI-3103</span>
          <div className="learning-display-copy">
            <span className="learning-label">{active.label}</span>
            <h3>{active.title}</h3>
            <p>{active.body}</p>
            <span className="learning-method">{active.method}</span>
          </div>
          <div className="learning-progress" aria-label={`Tahap ${active.index} dari lima`}>
            {lessons.map((lesson, index) => (
              <span className={index <= activeIndex ? "progress-segment is-active" : "progress-segment"} key={lesson.index} />
            ))}
          </div>
        </div>

        <div className="learning-steps">
          {lessons.map((lesson) => (
            <article className="learning-step" key={lesson.index}>
              <span className="step-marker">{lesson.index}</span>
              <div>
                <span className="learning-label">{lesson.label}</span>
                <h3>{lesson.title}</h3>
                <p>{lesson.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
