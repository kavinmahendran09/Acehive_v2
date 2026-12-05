import { NextRequest, NextResponse } from "next/server";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { RESOURCE_TYPES, YEARS, normaliseResource } from "@/lib/resources";

// Every resource for one year + type. The page filters by subject and
// search text on the client, so one request powers the whole page.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const year = YEARS.find((y) => y.value === searchParams.get("year"));
  const type = RESOURCE_TYPES.find((t) => t.value === searchParams.get("type"));

  if (!year || !type) {
    return NextResponse.json({ error: "A valid year and type are required" }, { status: 400 });
  }

  try {
    const snapshot = await getDocs(
      query(collection(db, "resources"), where("year", "==", year.value), where("resource_type", "==", type.value)),
    );
    const resources = snapshot.docs.map((doc) => normaliseResource(doc.id, doc.data()));

    return NextResponse.json(
      { resources },
      // Papers change rarely: let the CDN serve repeat requests.
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } },
    );
  } catch (error) {
    console.error("Error loading resources:", error);
    return NextResponse.json({ error: "Failed to load resources" }, { status: 500 });
  }
}
