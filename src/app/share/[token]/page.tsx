import SharedLink from "./shared-link";

export const instant = false;

export default async function SharedDocumentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedLink token={token} />;
}
