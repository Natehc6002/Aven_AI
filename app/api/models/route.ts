import { NextResponse } from "next/server";
import {
  getCooldownsMap,
  getProviderLatencyStats,
} from "@/lib/providers/manager";
import { getModelRegistry } from "@/lib/providers/registry";

export async function GET() {
  try {
    const registry = await getModelRegistry({
      cooldowns: getCooldownsMap(),
      includeLiveDiscovery: true,
    });
    const latencyStats = getProviderLatencyStats();
    return NextResponse.json({
      ...registry,
      latencyStats,
    });
  } catch (error) {
    console.error("Failed to load model registry:", error);
    return NextResponse.json(
      { error: "Failed to load model registry." },
      { status: 500 },
    );
  }
}
