import { DocShell, docMetadata } from "@/components/doc-shell";
import Content from "@/content/docs/roadmap.mdx";

export const metadata = docMetadata("roadmap");

export default function RoadmapPage() {
  return (
    <DocShell slug="roadmap">
      <Content />
    </DocShell>
  );
}
