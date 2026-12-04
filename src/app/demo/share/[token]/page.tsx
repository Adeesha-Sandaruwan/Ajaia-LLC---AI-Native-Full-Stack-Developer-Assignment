import DemoSharedLink from "./shared-link";

export const instant = false;

export default async function DemoSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <DemoSharedLink token={token} />;
}
