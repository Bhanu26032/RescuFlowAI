import Link from "next/link";
import { MessageCircleCheck } from "lucide-react";
export function Mark() {
  return (
    <span aria-hidden="true" className="mark">
      <MessageCircleCheck size={26} strokeWidth={2.4} />
    </span>
  );
}
export function Brand() {
  return (
    <Link className="brand" href="/">
      <Mark />
      <span>
        RescueFlow <b>AI</b>
      </span>
    </Link>
  );
}
