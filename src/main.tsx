import "@fontsource/barlow/400.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import { createRoot } from "react-dom/client";
import { Host } from "./host/Host.tsx";
import { Phone } from "./phone/Phone.tsx";
import "./style.css";

createRoot(document.getElementById("root")!).render(location.pathname.startsWith("/play") ? <Phone /> : <Host />);
