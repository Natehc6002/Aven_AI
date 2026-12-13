import { NextResponse } from "next/server";
import { getAllProviderStatuses, getFreeMode } from "@/lib/providers/config";
import { getCooldownsMap } from "@/lib/providers/manager";

export async function GET() {
  try {
    const [providers, freeMode] = await Promise.all([
      getAllProviderStatuses(getCooldownsMap()),
      getFreeMode(),
    ]);

    const configuredProviders = providers
      .filter((p) => p.hasKey && p.enabled)
      .map((p) => p.id);

    return NextResponse.json({
      status: "ok",
      app: "AVEN AI",
      freeMode,
      configuredCount: configuredProviders.length,
      configuredProviders,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { status: "error", app: "AVEN AI" },
      { status: 500 },
    );
  }
}
