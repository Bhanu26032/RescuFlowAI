import {
  ArrowUpRight,
  ArrowRight,
  MessagesSquare,
  PackageCheck,
  ShieldCheck,
  Headset,
} from "lucide-react";
import { Brand } from "./brand";
import { Delivery } from "./delivery";
export default function Home() {
  return (
    <main className="home">
      <header className="nav">
        <Brand />
        <nav>
          <a href="#how">How it works</a>
          <a href="/login">Operations</a>
          <a className="outline" href="/chat">
            My chat <ArrowUpRight size={17} />
          </a>
        </nav>
      </header>
      <section className="hero">
        <div>
          <div className="eyebrow">
            <span /> DELIVERY ASSISTANCE
          </div>
          <h1>
            Every failed delivery deserves a <em>second chance.</em>
          </h1>
          <p>
            Missed a package? Choose a new delivery time, correct your address
            or switch to prepaid in one private chat.
          </p>
          <a href="/chat" className="primary">
            Open my chat <ArrowRight size={20} />
          </a>
          <div className="languages">
            English <i /> हिंदी <i /> Hinglish <i /> தமிழ்
          </div>
        </div>
        <Delivery />
      </section>
      <section id="how" className="features" aria-label="How it works">
        {[
          [
            MessagesSquare,
            "Chat in your language",
            "Explain what happened in your own words.",
          ],
          [
            PackageCheck,
            "Review every change",
            "Confirm your choice and see when the delivery system accepts it.",
          ],
          [
            Headset,
            "Ask for a person",
            "Request help from the delivery team at any point in an active chat.",
          ],
          [
            ShieldCheck,
            "Keep details private",
            "Address details stay out of AI prompts. Never share a payment PIN.",
          ],
        ].map(([Icon, title, detail]) => (
          <article key={String(title)}>
            <Icon />
            <strong>{String(title)}</strong>
            <p>{String(detail)}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
