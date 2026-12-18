import { NextResponse } from "next/server";
import { gardeDirection } from "@/lib/direction";
import { listerPromotions } from "@/lib/queries";

export async function GET() {
  const { refus } = await gardeDirection("tarifs");
  if (refus) return refus;
  return NextResponse.json({ promotions: await listerPromotions() });
}
