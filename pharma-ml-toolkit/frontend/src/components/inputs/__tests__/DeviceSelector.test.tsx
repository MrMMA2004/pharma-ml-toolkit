import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

import {
  DeviceSelector,
  type DeviceOptionValue,
} from "@/components/inputs/DeviceSelector";
import {
  dlDeviceOptions,
  parseComputeDevicesReport,
  unmeasuredDlDeviceOptions,
} from "@/services/system/compute";

/**
 * part26 R16 — the capability-aware device selector's contract: the
 * option list comes from the MEASURED report (rendered verbatim, never
 * invented), a CPU-only host shows no cuda option at all (never a
 * fake GPU selector), an unavailable option is disabled with its own
 * reason and REJECTED on change, a stale unoffered selection surfaces
 * an honest alert, and the picked token propagates to the owning form.
 */

/** The measured CPU-only report (the shape the backend answers on this
 * sandbox's host) — the same payload the service suite pins. */
const CPU_ONLY_REPORT = parseComputeDevicesReport(
  {
    backend: { name: "pharmaml", version: "1.2.240" },
    measuredAt: "2026-12-06T04:44:38.969944+00:00",
    computeDevices: {
      dl: {
        family: "dl",
        engine: "torch",
        importable: true,
        version: "2.14.1+cpu",
        cpuAvailable: true,
        cudaAvailable: false,
        cudaBuildVersion: null,
        deviceCount: 0,
        devices: [],
        deviceTokens: ["auto", "cpu"],
        autoResolvesTo: "cpu",
        reason:
          "torch.cuda.is_available() is False on this host (torch " +
          "2.14.1+cpu; a CPU-only build) — the cuda token is NOT offered",
        probe: "torch.cuda.is_available()",
      },
      boosting: {
        family: "boosting",
        gpuEnabled: false,
        engines: [],
        note: "measured",
      },
      docking: {
        family: "docking",
        gpuEnabled: false,
        engines: [],
        gpuCapableEngines: [],
        note: "measured",
      },
    },
    scope: {
      implemented: ["the DL family's measured device report"],
      notImplemented: ["a boosting/docking GPU device selector"],
      note: "Every claim is measured at runtime.",
    },
  },
  "compute",
);

function Harness(props: {
  options: readonly DeviceOptionValue[];
  initial?: string;
}) {
  const [value, setValue] = useState(props.initial ?? "auto");
  return (
    <DeviceSelector
      label="device"
      explanation="The torch device the train request asks for."
      value={value}
      onChange={setValue}
      options={props.options}
      note={props.options.length > 0 ? "measured note" : null}
    />
  );
}

describe("DeviceSelector", () => {
  it("renders the option list from the measured report, verbatim", () => {
    const options = dlDeviceOptions(CPU_ONLY_REPORT);
    render(
      <DeviceSelector
        label="device"
        explanation="The torch device the train request asks for."
        value="auto"
        onChange={() => undefined}
        options={options}
        note="torch.cuda.is_available() is False on this host"
      />,
    );
    expect(screen.getByText("device")).toBeInTheDocument();
    expect(
      screen.getByText(/The torch device the train request asks for/),
    ).toBeInTheDocument();
    const select = screen.getByRole("combobox", { name: "device" });
    const rendered = within(select).getAllByRole("option");
    expect(rendered.map((option) => option.textContent)).toEqual([
      "auto (CPU — no CUDA device visible)",
      "cpu",
    ]);
    // the measured note rides under the control, verbatim
    expect(
      screen.getByText(/torch\.cuda\.is_available\(\) is False on this host/),
    ).toBeInTheDocument();
  });

  it("a CPU-only host shows NO cuda option — never a fake GPU selector", () => {
    render(<Harness options={dlDeviceOptions(CPU_ONLY_REPORT)} />);
    const select = screen.getByRole("combobox", { name: "device" });
    const values = within(select)
      .getAllByRole("option")
      .map((option) => (option as HTMLOptionElement).value);
    expect(values).toEqual(["auto", "cpu"]);
    expect(values).not.toContain("cuda");
    // no option whose own label IS the cuda token (the auto row's honest
    // "no CUDA device visible" disclosure is not a cuda option)
    expect(
      within(select).queryByRole("option", { name: /^cuda\b/i }),
    ).toBeNull();
  });

  it("an unavailable option renders disabled with its reason and is rejected on change", () => {
    const onChange = vi.fn();
    const options: readonly DeviceOptionValue[] = [
      { value: "auto", label: "auto", available: true, reason: null },
      {
        value: "cuda",
        label: "cuda",
        available: false,
        reason: "no CUDA device is visible to torch on this host",
      },
    ];
    render(
      <DeviceSelector
        label="device"
        explanation="The torch device the train request asks for."
        value="auto"
        onChange={onChange}
        options={options}
      />,
    );
    const select = screen.getByRole("combobox", { name: "device" });
    const cudaOption = within(select).getByRole("option", {
      name: /cuda — unavailable/,
    }) as HTMLOptionElement;
    expect(cudaOption.disabled).toBe(true);
    // the explanatory line rides under the control
    expect(
      screen.getByText(
        /cuda: no CUDA device is visible to torch on this host/,
      ),
    ).toBeInTheDocument();
    // the unavailable selection is REJECTED, never propagated
    fireEvent.change(select, { target: { value: "cuda" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a stale unoffered selection surfaces the honest alert, never a silent swap", () => {
    render(
      <DeviceSelector
        label="device"
        explanation="The torch device the train request asks for."
        value="cuda"
        onChange={() => undefined}
        options={dlDeviceOptions(CPU_ONLY_REPORT)}
      />,
    );
    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(/current selection cuda is not offered/);
  });

  it("a selection measured unavailable surfaces its own reason in the alert", () => {
    const options: readonly DeviceOptionValue[] = [
      { value: "auto", label: "auto", available: true, reason: null },
      {
        value: "cuda",
        label: "cuda",
        available: false,
        reason: "no CUDA device is visible to torch on this host",
      },
    ];
    render(
      <DeviceSelector
        label="device"
        explanation="The torch device the train request asks for."
        value="cuda"
        onChange={() => undefined}
        options={options}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/current selection cuda is not offered/);
    expect(alert).toHaveTextContent(
      /no CUDA device is visible to torch on this host/,
    );
  });

  it("selecting an offered option propagates the value", () => {
    render(<Harness options={dlDeviceOptions(CPU_ONLY_REPORT)} />);
    const select = screen.getByRole("combobox", { name: "device" }) as HTMLSelectElement;
    expect(select.value).toBe("auto");
    fireEvent.change(select, { target: { value: "cpu" } });
    expect(select.value).toBe("cpu");
    // the page's train request would now carry hyperparams.device=cpu
  });

  it("the unmeasured fallback renders auto+cpu only (cuda never unverified)", () => {
    render(<Harness options={unmeasuredDlDeviceOptions()} />);
    const select = screen.getByRole("combobox", { name: "device" });
    const values = within(select)
      .getAllByRole("option")
      .map((option) => (option as HTMLOptionElement).value);
    expect(values).toEqual(["auto", "cpu"]);
  });

  it("an empty measured list (torch absent) disables the control honestly", () => {
    render(
      <DeviceSelector
        label="device"
        explanation="The torch device the train request asks for."
        value="auto"
        onChange={() => undefined}
        options={[]}
        note="torch is not importable (ModuleNotFoundError) — no DL device claim is made"
      />,
    );
    const select = screen.getByRole("combobox", { name: "device" });
    expect(select).toBeDisabled();
    expect(
      screen.getByText(/no DL device claim is made/),
    ).toBeInTheDocument();
  });
});
