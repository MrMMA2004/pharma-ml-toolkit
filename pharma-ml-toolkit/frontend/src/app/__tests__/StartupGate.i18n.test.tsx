import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StartupGate } from "@/app/StartupGate";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 3) — the startup surface under the live
 * locale. The boot gate's own chrome (the honest failure headlines —
 * part14 D-3's cause-named rule —, the connecting prose, the retry
 * action, the ready diagnostic and the live-update banner) renders
 * from the dictionary in BOTH locales; the brand wordmark and the
 * stage/cause machine ids stay untranslated (machine data). The
 * English values are byte-identical to the pre-lane literals — the
 * contract suite pins them; this suite pins the Persian path.
 */

vi.mock("@/services/api/startup", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/startup")>();
  return {
    ...actual,
    initializeBackend: vi.fn(),
    restartBackend: vi.fn(),
  };
});

const stateListeners = new Set<(status: unknown) => void>();
const fakeStream = {
  status: { state: "idle", lastSequence: -1, attempts: 0, hello: null, terminalReason: null },
  onStateChange(cb: (status: unknown) => void) {
    stateListeners.add(cb);
    return () => {
      stateListeners.delete(cb);
    };
  },
};
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => fakeStream,
}));

const { initializeBackend, StartupError } = await import("@/services/api/startup");
const mockBoot = vi.mocked(initializeBackend);

function emitStreamState(status: unknown) {
  act(() => {
    fakeStream.status = status as typeof fakeStream.status;
    for (const listener of stateListeners) {
      listener(status);
    }
  });
}

describe("the startup surface under the live locale (phase 6 flight 3)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
    mockBoot.mockReset();
    stateListeners.clear();
    fakeStream.status = { state: "idle", lastSequence: -1, attempts: 0, hello: null, terminalReason: null };
  });

  it("renders the connecting state byte-identical under English, Persian under the live locale", async () => {
    mockBoot.mockReturnValue(new Promise(() => undefined));
    const { rerender } = render(
      <StartupGate>
        <p>workspaces</p>
      </StartupGate>,
    );
    expect(screen.getByRole("heading", { name: "Starting the local scientific backend" })).toBeInTheDocument();
    // the sr-only live region carries no aria-label — its accessible
    // name computes empty; the content is the assertion (the text IS
    // the announcement)
    expect(screen.getByRole("status")).toHaveTextContent("Backend startup in progress");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    rerender(
      <StartupGate>
        <p>workspaces</p>
      </StartupGate>,
    );
    expect(screen.getByRole("heading", { name: "راه‌اندازیِ پس‌زمینهٔ علمیِ محلی" })).toBeInTheDocument();
    expect(
      screen.getByText(/تکمیلِ دست‌دادنِ امنِ راه‌اندازی: اجرای sidecar پایتون/),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("راه‌اندازیِ پس‌زمینه در جریان است");
    // the brand wordmark stays (machine data, never translated)
    expect(screen.getByText("PharmaML Studio")).toBeInTheDocument();
  });

  it("names the failure cause honestly in Persian on the failed state", async () => {
    mockBoot.mockRejectedValueOnce(
      new StartupError("acquire", "the session token was refused", "auth"),
    );
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    render(
      <StartupGate>
        <p>workspaces</p>
      </StartupGate>,
    );
    // part14 D-3: the auth rejection is named for what it IS
    expect(
      await screen.findByRole("heading", { name: "پس‌زمینه درخواستِ این برنامه را رد کرد" }),
    ).toBeInTheDocument();
    // the machine ids stay machine; the frame words localize
    expect(screen.getByText(/مرحله: acquire · علت: auth/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "تلاشِ دوباره برای دست‌دادنِ راه‌اندازی" }),
    ).toBeInTheDocument();
    // the raw failure message stays verbatim (machine diagnostic)
    expect(screen.getByText("the session token was refused")).toBeInTheDocument();
  });

  it("renders the banner's reconnecting lane in Persian with the attempt count", async () => {
    mockBoot.mockResolvedValue({
      source: "dev-same-origin",
      version: "1.2.296",
      scientificCore: true,
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    render(
      <StartupGate>
        <p>workspaces</p>
      </StartupGate>,
    );
    await screen.findByTestId("startup-ready");
    emitStreamState({ state: "reconnecting", lastSequence: -1, attempts: 2, hello: null, terminalReason: null });
    // r734 flake repair (the CI-runner class): the reconnect banner is
    // asserted through waitFor so the gate's own async re-poll lane can
    // never race the synchronous read (the runner saw the ready state
    // once; local runs and the r733 CI runs were green -- the timing
    // window is real, so the assert is now timing-robust).
    await waitFor(() => {
      expect(
        screen.getByText("اتصالِ دوبارهٔ جریانِ رویدادِ زنده (تلاشِ 2)"),
      ).toBeInTheDocument();
    });
    emitStreamState({
      state: "closed",
      lastSequence: -1,
      attempts: 3,
      hello: null,
      terminalReason: "untrusted origin",
    });
    await waitFor(() => {
      expect(
        screen.getByText(/به‌روزرسانی‌های زنده بسته شد — untrusted origin؛ پیشرفتِ کار به نظرسنجیِ REST برمی‌گردد/),
      ).toBeInTheDocument();
    });
  });
});
