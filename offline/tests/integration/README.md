# Browser checks

Use Node.js 24 and an installed Chromium browser for the test runner. The application only requires an installed browser.

```powershell
node run.cjs "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" "C:/path/to/extracted/runtime" --assert
```

Add `--matrix` for the 24-case terminal mass/graph matrix, `--smoke` for browser workflows and presentation invariants, `--batch-four` for three batches of 12 four-step rows, or `--cold` for a fresh-profile startup sample. Omit the flag when benchmarking a reference build with known terminal-matrix rejections. Capture stdout as JSON.

Use `--structure-import` to exercise the single drop zone in Coupling and Custom Chemistry, including the multi-record preview, batch generation and ZIP contents, CDXML stereo and nested fragment connection order. The runner accepts the repository root launcher or the offline runtime. Pass the original `untitled(1).cdxml` or `pep1.cdxml` path immediately after that flag to verify the attachment and include it in the mixed drop. The pep1 check verifies the documented aromatic bond and preserved wedge information. The test supplies a synthetic CDXML document when the attachment path is omitted.

Use `--coupling-screenshots <output-directory>` to capture and validate desktop and narrow views of a 16-product preview from `file://`.

Use `--batch-extended` to measure the six combinations of 20 or 50 rows and 4, 8 or 15 alternating amide/CuAAC steps. Rows cycle through 20, 40 and 60 nt. Specify a single case, such as `50x15`, for a fresh process measurement. Single-case runs also accept `1x1` and `10x12`. Append `--distinct` to give every row a different final reagent while sharing its sequence and initial steps. Append `--profile-layout` for nested presentation timings. The output distinguishes the highest observed JS heap sample from each process's Windows peak working set. The maximum timer gap is a main-thread responsiveness proxy.

```powershell
node run.cjs "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" "C:/path/to/extracted/runtime" --batch-extended 50x15 --distinct
```

Use `--lengths` for one pass of the four-step 80, 100 and 200 nt checks and a one-step batch containing those lengths. If an individual route fails, the JSON reports its last attempted stage.

The fixture uses a synthetic RNA repeat and a synthetic tri-azide linker. The fixture MOL was generated once from the SMILES in synthetic.json and is included. No structure-generation dependencies or external files are required to run the tests.
