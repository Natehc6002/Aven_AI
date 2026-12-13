import { NextResponse } from "next/server";
import {
  BUILTIN_PROVIDERS,
  deleteCustomProvider,
  getAllProviderStatuses,
  getFreeMode,
  setFreeMode,
  updateBuiltinProvider,
  upsertCustomProvider,
} from "@/lib/providers/config";
import { getCooldownsMap } from "@/lib/providers/manager";
import type { BuiltinProviderId } from "@/lib/providers/types";

export async function GET() {
  try {
    const [providers, freeMode] = await Promise.all([
      getAllProviderStatuses(getCooldownsMap()),
      getFreeMode(),
    ]);
    return NextResponse.json({ providers, freeMode });
  } catch (error) {
    console.error("Error fetching providers:", error);
    return NextResponse.json(
      { error: "Failed to load provider configuration." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (typeof body.freeMode === "boolean") {
      await setFreeMode(body.freeMode);
    }

    if (body.action === "update_builtin" && body.providerId) {
      const valid = BUILTIN_PROVIDERS.some((p) => p.id === body.providerId);
      if (!valid) {
        return NextResponse.json(
          { error: "Unknown built-in provider." },
          { status: 400 },
        );
      }
      await updateBuiltinProvider(body.providerId as BuiltinProviderId, {
        enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
        apiKeys: Array.isArray(body.apiKeys)
          ? body.apiKeys
          : typeof body.apiKey === "string"
            ? body.apiKey
                .split(",")
                .map((k: string) => k.trim())
                .filter(Boolean)
            : undefined,
        baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
        accountId:
          typeof body.accountId === "string" ? body.accountId : undefined,
      });
    }

    if (body.action === "clear_key" && body.providerId) {
      const valid = BUILTIN_PROVIDERS.some((p) => p.id === body.providerId);
      if (valid) {
        await updateBuiltinProvider(body.providerId as BuiltinProviderId, {
          apiKeys: [],
        });
      }
    }

    if (body.action === "upsert_custom") {
      if (!body.name || !body.baseUrl || !body.modelId) {
        return NextResponse.json(
          { error: "Name, Base URL, and Model ID are required." },
          { status: 400 },
        );
      }
      await upsertCustomProvider({
        id: typeof body.id === "string" ? body.id : undefined,
        name: body.name,
        baseUrl: body.baseUrl,
        modelId: body.modelId,
        apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
        customHeaders:
          body.customHeaders && typeof body.customHeaders === "object"
            ? body.customHeaders
            : undefined,
        enabled: typeof body.enabled === "boolean" ? body.enabled : true,
        pricing: body.pricing || "free-tier",
        supportsVision: Boolean(body.supportsVision),
        supportsStreaming:
          typeof body.supportsStreaming === "boolean"
            ? body.supportsStreaming
            : true,
      });
    }

    const [providers, freeMode] = await Promise.all([
      getAllProviderStatuses(getCooldownsMap()),
      getFreeMode(),
    ]);
    return NextResponse.json({ providers, freeMode });
  } catch (error) {
    console.error("Error updating providers:", error);
    return NextResponse.json(
      { error: "Failed to save provider configuration." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "Custom provider id is required." },
        { status: 400 },
      );
    }
    const deleted = await deleteCustomProvider(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Custom provider not found." },
        { status: 404 },
      );
    }
    const providers = await getAllProviderStatuses(getCooldownsMap());
    return NextResponse.json({ providers });
  } catch (error) {
    console.error("Error deleting custom provider:", error);
    return NextResponse.json(
      { error: "Failed to delete custom provider." },
      { status: 500 },
    );
  }
}
