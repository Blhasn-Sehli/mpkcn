import { DocShell, docMetadata } from "@/components/doc-shell";
import Content from "@/content/docs/scroll-tour.mdx";

export const metadata = docMetadata("scroll-tour");

export default function ScrollTourPage() {
  return (
    <DocShell slug="scroll-tour">
      <Content />
    </DocShell>
  );
}
