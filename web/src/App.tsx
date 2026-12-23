import { AuthProvider, useAuth } from "./auth";
import { db } from "./supabase";
import { Link, Navigate, useRuta } from "./router";
import { fondo } from "./ui";
import Login from "./pages/Login";
import Horas from "./pages/Horas";
import Nominas from "./pages/Nominas";
import Maestros from "./pages/Maestros";
import Ultimos7 from "./pages/Ultimos7";
import Historial from "./pages/Historial";
import Calendario from "./pages/Calendario";
import Hoy from "./pages/Hoy";
import ImportarHoras from "./pages/ImportarHoras";
import Costes from "./pages/Costes";
import MiPersonal from "./pages/MiPersonal";
import ConexionChatGPT, { idAutorizacion } from "./pages/ConexionChatGPT";
import Cosechas from "./pages/Cosechas";
import Informes from "./pages/Informes";
import Facturas from "./pages/Facturas";
import Resultados from "./pages/Resultados";
import Asistente, { ConfiguracionIA, PanelIA } from "./pages/Asistente";
import { ajustes,piloto } from "./lib/ia-local";

type OpcionMenu = { to: string; texto: string; solo?: "gestion" | "admin" | "hist" | "registro" };

const MENU_PRINCIPAL: OpcionMenu[] = [
  { to: "/horas", texto: "⏱️ Horas" },
  { to: "/calendario", texto: "🗓️ Calendario" },
];

const MENU_GRUPOS: { texto: string; opciones: OpcionMenu[] }[] = [
  {
    texto: "Consultas",
    opciones: [
      { to: "/ayer", texto: "Ayer" },
      { to: "/cosechas", texto: "🌾 Cosechas" },
      { to: "/informes", texto: "📊 Informes (demo)" },
      { to: "/ultimos7", texto: "📅 Últimos 7 días" },
      { to: "/historial", texto: "📚 Historial", solo: "hist" },
    ],
  },
  {
    texto: "Gestión",
    opciones: [
      { to: "/resultados", texto: "Resultados por campaña", solo: "gestion" },
      { to: "/facturas", texto: "📷 Facturas", solo: "registro" },
      { to: "/nominas", texto: "🧾 Nóminas", solo: "gestion" },
      { to: "/costes", texto: "Costes", solo: "gestion" },
      { to: "/personal", texto: "Mi personal", solo: "registro" },
    ],
  },
  {
    texto: "Configuración",
    opciones: [
      { to: "/maestros", texto: "🗂️ Maestros", solo: "admin" },
      ...(piloto ? [{to:"/ia",texto:"Inteligencia artificial",solo:"admin" as const}] : []),
      { to: "/importar", texto: "Importar Excel", solo: "admin" },
    ],
  },
];

/** Guarda la altura de la cabecera (--cab-h) para que Horas ocupe justo el resto de la pantalla. Función estable: se ejecuta una sola vez. */
function medirCabecera(el: HTMLElement | null) {
  if (!el) return;
  const poner = () => document.documentElement.style.setProperty("--cab-h", `${el.offsetHeight}px`);
  poner();
  new ResizeObserver(poner).observe(el);
}

function Shell() {
  const { cargando, session, perfil, puedeGestionar, puedeRegistrar, esAdmin } = useAuth();
  const ruta = useRuta();
  if (cargando) return <p className="mt-[30vh] text-center text-stone-500">Cargando…</p>;
  if (!session) return <Login />;
  if (!perfil) return <p className="mt-[30vh] text-center text-stone-500">Tu usuario no tiene perfil activo. Habla con el administrador.</p>;
  if (perfil.rol === "produccion" && ruta !== "/cosechas") return <Navigate to="/cosechas" />;

  const puedeVer = (m: OpcionMenu) => !m.solo || (m.solo === "admin" ? esAdmin : m.solo === "registro" ? puedeRegistrar : m.solo === "hist" ? (perfil.rol === "administrador" || perfil.rol === "encargado") : puedeGestionar);
  const opcionesPrincipales = MENU_PRINCIPAL.filter((m) => perfil.rol === "produccion" ? m.to === "/cosechas" : puedeVer(m));
  const gruposVisibles = (perfil.rol === "produccion" ? [] : MENU_GRUPOS).map((grupo) => ({ ...grupo, opciones: grupo.opciones.filter(puedeVer) })).filter((grupo) => grupo.opciones.length > 0);

  const Pagina = ruta === "/conectar-chatgpt" || idAutorizacion() ? ConexionChatGPT : piloto && ruta === "/ia" && esAdmin ? ConfiguracionIA : piloto && ruta === "/asistente" ? Asistente : puedeGestionar && ruta === "/resultados" ? Resultados : ruta === "/facturas" ? Facturas : ruta === "/informes" ? Informes : ruta === "/personal" ? MiPersonal : ruta === "/cosechas" ? Cosechas : ruta === "/nominas" ? Nominas : ruta === "/maestros" ? Maestros : ruta === "/ultimos7" ? Ultimos7 : ruta === "/historial" ? Historial : ruta === "/calendario" ? Calendario : ruta === "/importar" ? ImportarHoras : ruta === "/costes" ? Costes : ruta === "/ayer" || ruta === "/hoy" || ruta === "/" ? Hoy : Horas;
  return (
    <div className="fr-fondo min-h-screen" style={fondo}>
      <header ref={medirCabecera} className="fr-cabecera sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <span className="fr-marca flex items-center gap-2"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="FRUNET" className="fr-logo" /><small>Control de fincas</small></span>
          <nav className="fr-nav flex flex-wrap gap-2 text-sm">
            {opcionesPrincipales.map((m) => (
              <Link key={m.to} to={m.to} className={`fr-pestana ${(ruta === m.to || (m.to === "/ayer" && (ruta === "/" || ruta === "/hoy"))) ? "fr-pestana-activa" : ""}`}>{m.texto}</Link>
            ))}
            {gruposVisibles.map((grupo) => {
              const grupoActivo = grupo.opciones.some((m) => ruta === m.to || (m.to === "/ayer" && (ruta === "/" || ruta === "/hoy")));
              return (
                <details key={grupo.texto} className="fr-menu-grupo" onClick={e => { if ((e.target as HTMLElement).closest("a")) e.currentTarget.open = false; }}>
                  <summary className={`fr-pestana fr-menu-resumen ${grupoActivo ? "fr-pestana-activa" : ""}`}>{grupo.texto}<span aria-hidden="true">⌄</span></summary>
                  <div className="fr-menu-desplegable">
                    {grupo.opciones.map((m) => (
                      <Link key={m.to} to={m.to} className={`fr-menu-opcion ${ruta === m.to ? "fr-menu-opcion-activa" : ""}`}>{m.texto}</Link>
                    ))}
                  </div>
                </details>
              );
            })}
          </nav>
          <span className="fr-usuario ml-auto flex items-center gap-2 text-xs text-stone-600">
            <span className="fr-usuario-texto">{perfil.nombre} · {perfil.rol}</span>
            <button className="btn-ghost !px-3 !py-1 text-xs" onClick={() => db.auth.signOut()}>Cerrar sesión</button>
          </span>
        </div>
      </header>
      <main className="px-4 py-5"><Pagina key={perfil.id} /></main>
      {piloto && perfil.rol!=="produccion" && ajustes().activo && !["/asistente","/ia","/conectar-chatgpt"].includes(ruta) &&
        <PanelIA key={perfil.id+":"+ruta} />}
    </div>
  );
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>;
}
