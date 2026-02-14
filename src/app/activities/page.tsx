"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

type Activity = {
  key: string;
  title: string;
  subtitle?: string;
  requiresGiftConfirm?: boolean; // para el LEGO (#7)
};

type PhotoRow = {
  activity_key: string;
  photo_url: string;
};

export default function ActivitiesPage() {
  const router = useRouter();

  const activities: Activity[] = useMemo(
    () => [
      { key: "random", title: "0) Foto random 💫" },

      { key: "morning", title: "1) Foto en la mañana ☀️" },
      { key: "lunch", title: "2) Foto almorzando 🍽️" },
      { key: "movie", title: "3) Foto viendo película 🎬" },
      { key: "gokarts", title: "4) Foto en los go karts 🏎️" },
      { key: "road", title: "5) Foto de camino al restaurante 🚗" },
      { key: "restaurant", title: "6) Foto en el restaurante 🍷" },

      // El 7 se desbloquea con el botón "Ya tengo el regalo"
      {
        key: "lego",
        title: "7) Arma el lego y tómate una foto 🧱📸",
        requiresGiftConfirm: true,
      },
    ],
    [],
  );

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  // urls por actividad
  const [photos, setPhotos] = useState<Record<string, string>>({});

  // control del regalo
  const [giftConfirmed, setGiftConfirmed] = useState(false);

  // collage
  const [collageUrl, setCollageUrl] = useState<string | null>(null);
  const [collageGenerating, setCollageGenerating] = useState(false);

  // 1) Verifica sesión y carga fotos existentes
  useEffect(() => {
    const run = async () => {
      setLoading(true);

      const { data: authData, error: authErr } = await supabase.auth.getUser();
      if (authErr || !authData?.user) {
        router.push("/auth");
        return;
      }

      setUserId(authData.user.id);

      const { data, error } = await supabase
        .from("activity_photos")
        .select("activity_key, photo_url")
        .eq("user_id", authData.user.id);

      if (error) {
        console.error(error);
      } else {
        const map: Record<string, string> = {};
        (data as PhotoRow[]).forEach(
          (r) => (map[r.activity_key] = r.photo_url),
        );
        setPhotos(map);
      }

      // si ya existe foto lego, asumimos que el regalo fue confirmado
      if ((data as PhotoRow[] | null)?.some((r) => r.activity_key === "lego")) {
        setGiftConfirmed(true);
      }

      setLoading(false);
    };

    run();
  }, [router]);

  const completedKeys = useMemo(() => new Set(Object.keys(photos)), [photos]);

  // regla: una actividad está habilitada si la anterior está completa
  // excepto lego: requiere giftConfirmed
  const isEnabled = (index: number, act: Activity) => {
    if (index === 0) return true;

    // si es lego, depende del botón regalo
    if (act.requiresGiftConfirm) return giftConfirmed;

    // para las demás, depende de la anterior
    const prev = activities[index - 1];
    return completedKeys.has(prev.key);
  };

  // ✅ "main" ahora es del 0 al 6 (sin lego)
  const allMainDone = useMemo(() => {
    return [
      "random",
      "morning",
      "lunch",
      "movie",
      "gokarts",
      "road",
      "restaurant",
    ].every((k) => completedKeys.has(k));
  }, [completedKeys]);

  const allDone = useMemo(() => {
    return activities.every((a) => completedKeys.has(a.key));
  }, [activities, completedKeys]);

  const uploadForActivity = async (actKey: string, file: File) => {
    if (!userId) return;

    if (!file.type.startsWith("image/")) {
      alert("Por favor sube una imagen.");
      return;
    }

    // ✅ mejor: 1 archivo por actividad (se reemplaza siempre)
    const ext = file.name.split(".").pop() || "jpg";
    const filePath = `${userId}/${actKey}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("valentine-photos")
      .upload(filePath, file, { upsert: true });

    if (upErr) {
      console.error(upErr);
      alert("Error subiendo la foto. Revisa las policies del bucket.");
      return;
    }

    const { data: pub } = supabase.storage
      .from("valentine-photos")
      .getPublicUrl(filePath);

    const photoUrl = pub.publicUrl;

    const { error: dbErr } = await supabase
      .from("activity_photos")
      .upsert(
        { user_id: userId, activity_key: actKey, photo_url: photoUrl },
        { onConflict: "user_id,activity_key" },
      );

    if (dbErr) {
      console.error(dbErr);
      alert("Error guardando en la base de datos.");
      return;
    }

    setPhotos((prev) => ({ ...prev, [actKey]: photoUrl }));
  };

  const confirmGift = () => {
    setGiftConfirmed(true);
    alert("¡Listo! Se desbloqueó el LEGO 🧱💘");
  };

  // Collage con Canvas (2 columnas x 4 filas para 8 fotos (0-7))
  const generateCollage = async () => {
    setCollageGenerating(true);
    setCollageUrl(null);

    try {
      const order = activities.map((a) => a.key);
      const urls = order.map((k) => photos[k]).filter(Boolean);

      if (urls.length !== activities.length) {
        alert("Faltan fotos para generar el collage.");
        setCollageGenerating(false);
        return;
      }

      const cols = 2;
      const rows = 4;

      const cellW = 600;
      const cellH = 600;

      const canvas = document.createElement("canvas");
      canvas.width = cols * cellW;
      canvas.height = rows * cellH;

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas context");

      // fondo
      ctx.fillStyle = "#0b0b0f";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const images = await Promise.all(
        urls.map(
          (u) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.crossOrigin = "anonymous";
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = u;
            }),
        ),
      );

      const drawCover = (
        img: HTMLImageElement,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        const iw = img.width;
        const ih = img.height;
        const ir = iw / ih;
        const r = w / h;

        let sx = 0,
          sy = 0,
          sw = iw,
          sh = ih;

        if (ir > r) {
          sh = ih;
          sw = ih * r;
          sx = (iw - sw) / 2;
        } else {
          sw = iw;
          sh = iw / r;
          sy = (ih - sh) / 2;
        }

        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
      };

      images.forEach((img, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const x = c * cellW;
        const y = r * cellH;

        drawCover(img, x + 16, y + 16, cellW - 32, cellH - 32);
      });

      // ✅ quitado "Nuestros Recuerdos 💘" (no escribimos texto)
      const dataUrl = canvas.toDataURL("image/png");
      setCollageUrl(dataUrl);
    } catch (e) {
      console.error(e);
      alert("No se pudo generar el collage.");
    } finally {
      setCollageGenerating(false);
    }
  };

  const downloadCollage = () => {
    if (!collageUrl) return;
    const a = document.createElement("a");
    a.href = collageUrl;
    a.download = "collage-valentine.png";
    a.click();
  };

  const logout = async () => {
    await supabase.auth.signOut();
    router.push("/auth");
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center text-white">
        Cargando...
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6 bg-gradient-to-b from-black via-zinc-950 to-black text-white">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold">Activities 💘</h1>
            <p className="text-zinc-300 mt-2">
              Sube una foto en cada actividad para desbloquear la siguiente ✨
            </p>
          </div>

          <button
            onClick={logout}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700"
          >
            Logout
          </button>
        </div>

        {/* ✅ Mensaje del regalo (cuando 0-6 estén listos) */}
        {allMainDone && !giftConfirmed && (
          <div className="mt-6 p-4 rounded-2xl border border-pink-500/30 bg-pink-500/10">
            <p className="text-lg font-semibold">
              🎁 Desbloqueaste el último regalo…
            </p>
            <p className="text-zinc-200 mt-1">
              Ve a casa y tómate una foto con él. Luego presiona el botón para
              desbloquear el LEGO.
            </p>

            <button
              onClick={confirmGift}
              className="mt-4 px-5 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 font-semibold"
            >
              Ya tengo el regalo ✅
            </button>
          </div>
        )}

        <div className="mt-8 grid gap-5">
          {activities.map((act, idx) => {
            const enabled = isEnabled(idx, act);
            const url = photos[act.key];

            return (
              <div
                key={act.key}
                className={`rounded-2xl border p-4 ${
                  enabled
                    ? "border-white/10 bg-white/5"
                    : "border-white/5 bg-white/3 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl font-bold">{act.title}</h2>
                  {url ? (
                    <span className="text-sm px-3 py-1 rounded-full bg-green-500/15 text-green-200 border border-green-500/25">
                      Completado ✅
                    </span>
                  ) : (
                    <span className="text-sm px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-white/10">
                      Pendiente
                    </span>
                  )}
                </div>

                <div className="mt-4 grid sm:grid-cols-2 gap-4 items-start">
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-black/20 aspect-square flex items-center justify-center">
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={act.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-zinc-400 text-center px-4">
                        {enabled
                          ? "Sube tu foto aquí 📸"
                          : "Completa la actividad anterior para desbloquear 🔒"}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-zinc-300 text-sm mb-2">
                      {enabled ? "Subir imagen" : "Bloqueado"}
                    </label>

                    <input
                      type="file"
                      accept="image/*"
                      disabled={!enabled}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        uploadForActivity(act.key, f);
                        e.currentTarget.value = "";
                      }}
                      className="block w-full text-sm
                        file:mr-4 file:py-2 file:px-4
                        file:rounded-xl file:border-0
                        file:bg-pink-500 file:text-white
                        hover:file:bg-pink-400
                        disabled:opacity-50 disabled:cursor-not-allowed
                      "
                    />

                    <p className="text-zinc-500 text-xs mt-2">
                      Tip: si subes la foto equivocada, vuelve a subir y se
                      reemplaza.
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Collage */}
        <div className="mt-10 p-5 rounded-2xl border border-white/10 bg-white/5">
          <h3 className="text-2xl font-bold">Recuerdos 🖼️</h3>
          <p className="text-zinc-300 mt-2">
            Cuando estén todas las fotos, se desbloquea el collage descargable.
          </p>

          <div className="mt-4 flex flex-wrap gap-3 items-center">
            <button
              onClick={generateCollage}
              disabled={!allDone || collageGenerating}
              className="px-5 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {collageGenerating ? "Generando..." : "Generar collage"}
            </button>

            <button
              onClick={downloadCollage}
              disabled={!collageUrl}
              className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Descargar
            </button>

            {!allDone && (
              <span className="text-sm text-zinc-400">
                🔒 Completa todas las actividades para habilitarlo.
              </span>
            )}
          </div>

          {collageUrl && (
            <div className="mt-5 rounded-xl overflow-hidden border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={collageUrl} alt="Collage" className="w-full" />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
