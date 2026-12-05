import { NextRequest, NextResponse } from "next/server";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normaliseResource } from "@/lib/resources";

// One resource, so the resource page works on refresh and from shared links.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  try {
    const snap = await getDoc(doc(db, "resources", id));
    if (!snap.exists()) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(
      { resource: normaliseResource(snap.id, snap.data()) },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } },
    );
  } catch (error) {
    console.error("Error loading resource:", error);
    return NextResponse.json({ error: "Failed to load resource" }, { status: 500 });
  }
}
