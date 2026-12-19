#!/usr/bin/env python3
"""r723 restore: copy the classified R723-RESTORE files (58 = 60 minus the two
stale divergent skill mirrors r721/r722 already dispositioned) from
scratch/quarantine_r723/ back to their repo paths. Idempotent, byte-exact."""
import os
import shutil

REPO = "/home/z/my-project"
Q = os.path.join(REPO, "scratch", "quarantine_r723")

EXCLUDE = {
    "skills/microbiology-amr/SKILL.md",  # the r722-dispositioned divergent mirror
    "skills/fullstack-dev/SKILL.md",     # the r721-dispositioned divergent mirror
}

RESTORE = [
    "pharma-ml-toolkit/CHANGELOG.md",
    "pharma-ml-toolkit/frontend/src/components/docking/__tests__/GridBoxViewer.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/components/quality/__tests__/DataQualityCard.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/components/quality/__tests__/DataQualityCard.test.tsx",
    "pharma-ml-toolkit/frontend/src/components/settings/SettingsPanel.tsx",
    "pharma-ml-toolkit/frontend/src/components/settings/__tests__/SettingsPanel.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/bacteriology/BacteriologyPage.tsx",
    "pharma-ml-toolkit/frontend/src/features/bacteriology/__tests__/AmrOrganisms.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/dl/__tests__/DLConfigureModel.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/dl/__tests__/DLValidate.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/dl/__tests__/DLVisualize.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/generative/GenerativePage.tsx",
    "pharma-ml-toolkit/frontend/src/features/generative/__tests__/GenerativePagePlumbing.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/MLPage.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLAdmet.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLDistributions.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLDrugResponse.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLDta.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLExperimentalDesign.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLExperimentalDesignAria.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLFeatureSelection.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLMultiobjective.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLMultiresponse.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLMultiresponseAria.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLPharmacogenomics.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLReinforcement.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLRepurposing.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLResidualAria.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLSelectDataset.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLSemiSupervised.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLUnsupervised.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLWorkflowBuilder.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/MLWorkflowBuilderAria.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/SemiSupervisedRegressionLane.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/pkpd/PKPDPage.tsx",
    "pharma-ml-toolkit/frontend/src/features/visualization/__tests__/VizPlotFamilies.i18n.test.tsx",
    "pharma-ml-toolkit/frontend/src/features/workflows/definitions.ts",
    "pharma-ml-toolkit/frontend/src/services/i18n/__tests__/locales.test.ts",
    "pharma-ml-toolkit/frontend/src/services/i18n/en.ts",
    "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts",
    "pharma-ml-toolkit/frontend/src/services/settings/__tests__/store.test.ts",
    "pharma-ml-toolkit/frontend/src/services/settings/store.ts",
    "pharma-ml-toolkit/frontend/src/services/settings/types.ts",
    "pharma-ml-toolkit/src/pharmaml/api/routes/applicability_domain.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/artifacts.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/chemistry.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/datasets.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/dl.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/docking.py",
    "pharma-ml-toolkit/src/pharmaml/api/routes/generative.py",
    "pharma-ml-toolkit/src/pharmaml/chem/__init__.py",
    "pharma-ml-toolkit/src/pharmaml/ml/__init__.py",
    "pharma-ml-toolkit/src/pharmaml/studio/__init__.py",
    "pharma-ml-toolkit/src/pharmaml/viz/__init__.py",
    "pharma-ml-toolkit/tests/test_frontend_i18n.py",
    "src/lib/toolkit-stats.ts",
]

restored, skipped = 0, 0
for p in RESTORE:
    if p in EXCLUDE:
        skipped += 1
        continue
    qname = os.path.join(Q, p.replace("/", "__"))
    dest = os.path.join(REPO, p)
    with open(qname, "rb") as f:
        data = f.read()
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "wb") as f:
        f.write(data)
    restored += 1

print(f"restored {restored} files, skipped {skipped} stale skill mirrors")
