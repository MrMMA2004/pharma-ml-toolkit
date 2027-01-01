# Cheminformatics Checklist

- [ ] Invalid SMILES counted by row with reason; never silently dropped.
- [ ] Standardization changes recorded; salt/stereo behavior explicit.
- [ ] Duplicate canonical SMILES counted (isomeric and non-isomeric).
- [ ] Undefined stereocenters reported when stereo matters.
- [ ] Descriptor names/dimensions/missing-value policy checked.
- [ ] Fingerprint radius/bits match training configuration.
- [ ] Scaffold assignment reports unassigned molecules.
- [ ] RDKit remains optional with honest DependencyError.
- [ ] Edge cases tested: empty, invalid, salts, isotopes, single atoms.
