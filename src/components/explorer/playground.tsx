"use client";

import {
  Activity,
  Atom,
  Boxes,
  BadgeCheck,
  Brain,
  Calculator,
  Database,
  Dna,
  FlaskConical,
  GitCompare,
  Layers,
  Microscope,
  ScanSearch,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PharmaCalcs } from "@/components/explorer/playground/pharma-calcs";
import { MlPlayground } from "@/components/explorer/playground/ml-playground";
import { BiologyPlayground } from "@/components/explorer/playground/biology-playground";
import { DockingParser } from "@/components/explorer/playground/docking-parser";
import { ConsensusRescore } from "@/components/explorer/playground/consensus-rescore";
import { FeatureFactory } from "@/components/explorer/playground/feature-factory";
import { LigandPrep } from "@/components/explorer/playground/ligand-prep";
import { BatchConfigs } from "@/components/explorer/playground/batch-configs";
import { PkSimulator } from "@/components/explorer/playground/pk-simulator";
import { LigandReconciler } from "@/components/explorer/playground/ligand-reconciler";
import { SurgeryCards } from "@/components/explorer/playground/surgery-cards";
import { SaScoreCard } from "@/components/explorer/playground/sa-score-card";
import { MctsCard } from "@/components/explorer/playground/mcts-card";
import { MdAnalysis } from "@/components/explorer/playground/md-analysis";
import { SessionReport } from "@/components/explorer/playground/session-report";
import { DataTools } from "@/components/explorer/playground/data-tools";
import { DataExtras } from "@/components/explorer/playground/data-extras";
import { HeatmapExplorer } from "@/components/explorer/playground/heatmap-explorer";
import { ChemLab } from "@/components/explorer/playground/chem-lab";
import { DockingExtras } from "@/components/explorer/playground/docking-extras";
import { GenerativeExtras } from "@/components/explorer/playground/generative-extras";
import { DeepLearningCard } from "@/components/explorer/playground/deep-learning-card";
import { StudioDiagnostics } from "@/components/explorer/playground/studio-diagnostics";
import { CardFinderTrigger } from "@/components/explorer/playground/card-finder";
import { useToolkitStore } from "@/lib/store";

/** Playground: pharma calculators / PK-PD explorer / ML training / cell line
 * biology / docking parser + consensus rescore + ligand prep / feature
 * factory / ligand-set reconciler / molecule surgery / molecular-dynamics
 * analysis (round 249's pharmaml.md twins). The active sub-tab and the
 * PK/PD state live in the store so both survive switching away and back. */
export function Playground() {
  const playgroundTab = useToolkitStore((s) => s.playgroundTab);
  const setPlaygroundTab = useToolkitStore((s) => s.setPlaygroundTab);

  return (
    <Tabs
      value={playgroundTab}
      onValueChange={setPlaygroundTab}
      className="w-full"
    >
      {/* The Next.js console's sub-tab strip and card finder. The dialog
          is mounted at page level so its shortcut works from any top tab. */}
      <div className="flex flex-wrap items-center justify-center gap-2">
      <TabsList className="thin-scrollbar mx-auto grid h-auto w-full max-w-3xl grid-cols-2 gap-1 overflow-x-auto p-1 sm:grid-cols-4 lg:flex lg:max-w-none lg:flex-wrap lg:justify-center lg:[&>button]:flex-none">
        <TabsTrigger
          value="calculators"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Calculator className="size-4 shrink-0" aria-hidden />
          Calculators
        </TabsTrigger>
        <TabsTrigger
          value="pk"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Activity className="size-4 shrink-0" aria-hidden />
          PK / PD
        </TabsTrigger>
        <TabsTrigger
          value="ml"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Brain className="size-4 shrink-0" aria-hidden />
          ML Training
        </TabsTrigger>
        <TabsTrigger
          value="biology"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Microscope className="size-4 shrink-0" aria-hidden />
          Cell Line Bio
        </TabsTrigger>
        <TabsTrigger
          value="docking"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <ScanSearch className="size-4 shrink-0" aria-hidden />
          Docking Parser
        </TabsTrigger>
        <TabsTrigger
          value="features"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          Features
        </TabsTrigger>
        <TabsTrigger
          value="ligandprep"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Boxes className="size-4 shrink-0" aria-hidden />
          Ligand Prep
        </TabsTrigger>
        <TabsTrigger
          value="reconciler"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <GitCompare className="size-4 shrink-0" aria-hidden />
          Ligand Sets
        </TabsTrigger>
        {/* Surgery is a separate Next.js web-console demonstration tab. */}
        <TabsTrigger
          value="generative"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Dna className="size-4 shrink-0" aria-hidden />
          Surgery
        </TabsTrigger>
        {/* (round 249) the Molecular Dynamics sub-tab — the pharmaml.md
            web twins: .xvg/.ndx export parser, trajectory analysis lab
            and the ecosystem reference grid. */}
        <TabsTrigger
          value="md"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Atom className="size-4 shrink-0" aria-hidden />
          Molecular Dynamics
        </TabsTrigger>
        {/* Browser-side data utilities missing from the retired GUIs' Playground/Studio. */}
        <TabsTrigger
          value="data"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Database className="size-4 shrink-0" aria-hidden />
          Data &amp; Tables
        </TabsTrigger>
        <TabsTrigger
          value="chem"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <Layers className="size-4 shrink-0" aria-hidden />
          Chem Lab
        </TabsTrigger>
        <TabsTrigger
          value="diagnostics"
          className="min-h-11 gap-1.5 px-2 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm sm:px-3 sm:text-sm"
        >
          <BadgeCheck className="size-4 shrink-0" aria-hidden />
          Diagnostics
        </TabsTrigger>
      </TabsList>
        <CardFinderTrigger />
      </div>
      {/* This web-console session report walks persisted browser state on
          every sub-tab, so it sits above the tab content. */}
      <div className="mt-4 sm:mt-6">
        <SessionReport />
      </div>
      <TabsContent value="calculators" className="mt-4 sm:mt-6">
        <PharmaCalcs />
      </TabsContent>
      <TabsContent value="pk" className="mt-4 sm:mt-6">
        <PkSimulator />
      </TabsContent>
      <TabsContent value="ml" className="mt-4 sm:mt-6">
        <div className="space-y-4 sm:space-y-6">
          <MlPlayground />
          <DeepLearningCard />
        </div>
      </TabsContent>
      <TabsContent value="biology" className="mt-4 sm:mt-6">
        <BiologyPlayground />
      </TabsContent>
      <TabsContent value="docking" className="mt-4 sm:mt-6">
        <div className="space-y-4 sm:space-y-6">
          <DockingParser />
          <ConsensusRescore />
          <DockingExtras />
        </div>
      </TabsContent>
      <TabsContent value="features" className="mt-4 sm:mt-6">
        <FeatureFactory />
      </TabsContent>
      <TabsContent value="ligandprep" className="mt-4 sm:mt-6">
        <div className="space-y-4 sm:space-y-6">
          <LigandPrep />
          <BatchConfigs />
        </div>
      </TabsContent>
      <TabsContent value="reconciler" className="mt-4 sm:mt-6">
        <LigandReconciler />
      </TabsContent>
      <TabsContent value="generative" className="mt-4 sm:mt-6">
        <div className="space-y-4 sm:space-y-6">
          <SaScoreCard />
          <SurgeryCards />
          <MctsCard />
          <GenerativeExtras />
        </div>
      </TabsContent>
      <TabsContent value="md" className="mt-4 sm:mt-6">
        <MdAnalysis />
      </TabsContent>
      <TabsContent value="data" className="mt-4 sm:mt-6">
        <div className="space-y-4 sm:space-y-6">
          <DataTools />
          <DataExtras />
          <HeatmapExplorer />
        </div>
      </TabsContent>
      <TabsContent value="chem" className="mt-4 sm:mt-6">
        <ChemLab />
      </TabsContent>
      <TabsContent value="diagnostics" className="mt-4 sm:mt-6">
        <StudioDiagnostics />
      </TabsContent>
    </Tabs>
  );
}
