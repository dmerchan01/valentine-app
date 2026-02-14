"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();

  // Área donde se moverá el botón "No"
  const areaRef = useRef<HTMLDivElement | null>(null);

  // Posición del botón "No"
  const [noPos, setNoPos] = useState({ x: 0, y: 0 });

  // Para evitar moverlo fuera del área
  const [areaSize, setAreaSize] = useState({ w: 0, h: 0 });

  // Tamaño aproximado del botón "No" (para calcular bordes)
  const noBtnSize = useMemo(() => ({ w: 120, h: 44 }), []);

  // Lee el tamaño del área (responsive)
  useEffect(() => {
    const update = () => {
      if (!areaRef.current) return;
      const rect = areaRef.current.getBoundingClientRect();
      setAreaSize({ w: rect.width, h: rect.height });
      // Set initial position for the "No" button
      setNoPos({
        x: Math.max(0, Math.floor(rect.width / 2 - noBtnSize.w / 2)),
        y: Math.max(0, Math.floor(rect.height * 0.65)),
      });
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [noBtnSize.w]);

  const moveNoButton = () => {
    if (!areaRef.current) return;

    const padding = 12;
    const maxX = Math.max(padding, areaSize.w - noBtnSize.w - padding);
    const maxY = Math.max(padding, areaSize.h - noBtnSize.h - padding);

    // Nueva posición aleatoria
    const x = Math.floor(padding + Math.random() * (maxX - padding));
    const y = Math.floor(padding + Math.random() * (maxY - padding));

    setNoPos({ x, y });
  };

  const goYes = () => {
    router.push("/auth");
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-black via-zinc-950 to-black">
      <div className="w-full max-w-md text-center">
        <h1 className="text-4xl font-extrabold text-white drop-shadow">
          ¿Quieres ser mi San Valentine? 💘
        </h1>

        <p className="text-zinc-300 mt-3">
          Piénsalo bien... (elige con cuidado 😌)
        </p>

        {/* Área de juego para el botón "No" */}
        <div
          ref={areaRef}
          className="relative mt-10 w-full h-[320px] rounded-2xl border border-white/10 bg-white/5 overflow-hidden"
        >
          {/* Botón SÍ fijo */}
          <div className="absolute left-1/2 -translate-x-1/2 bottom-6">
            <button
              onClick={goYes}
              className="px-8 py-3 rounded-xl bg-pink-500 hover:bg-pink-400 text-white font-semibold shadow-lg active:scale-95 transition"
            >
              Sí 💖
            </button>
          </div>

          {/* Botón NO que se mueve */}
          <button
            onClick={moveNoButton}
            onMouseEnter={moveNoButton} // en desktop también “huye”
            className="absolute px-7 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-semibold shadow-md active:scale-95 transition"
            style={{
              left: 0,
              top: 0,
              transform: `translate(${noPos.x}px, ${noPos.y}px)`,
              width: `${noBtnSize.w}px`,
              height: `${noBtnSize.h}px`,
            }}
          >
            No 😅
          </button>

          {/* corazones sutiles */}
          <div className="absolute inset-0 pointer-events-none opacity-20">
            <div className="absolute top-6 left-6 text-2xl">💗</div>
            <div className="absolute top-14 right-10 text-xl">💘</div>
            <div className="absolute bottom-24 left-12 text-xl">💞</div>
            <div className="absolute bottom-32 right-14 text-2xl">💖</div>
          </div>
        </div>

        <p className="text-zinc-500 text-sm mt-4">
          Tip: si intentas presionar “No”, puede que se escape 😈
        </p>
      </div>
    </main>
  );
}
