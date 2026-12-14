# Test Results: local JUnit viewer and optional CI upload

**Test Results** (sidebar) is a local JUnit XML viewer first. Open any folder of reports and browse folders → XML files → suites → cases. **Storage Sync is optional** — use it only when CI should publish artifacts that Gitoza can import.

## Viewing locally (no Storage Sync required)

1. Open **Test Results** in the sidebar.
2. Click **Open folder…** and choose a directory that contains JUnit `.xml` files (any nested layout).
3. Expand folders and files in the left tree; select a test case to see failure details on the right.

The chosen folder is remembered per workspace on this machine. Clearing the folder preference falls back to an inferred path when Storage Sync is already set up (see Migration below).

## Optional: Import from Storage Sync

If the workspace has **Storage Sync** configured (S3 or local sync folder):

1. Point CI at the path convention below (or mirror/mount that tree locally).
2. In **Test Results**, click **Import from Storage Sync** to download/refresh artifacts into the app cache (and re-index).
3. The tree reloads from the active results folder (cache for S3, or `{local_assets}/{repo_slug}/test_results` when that local tree already exists).

You can also open the mirrored/synced folder directly with **Open folder…** and skip Import when files are already on disk.

## Path convention (CI / team storage)

Import requires XML under `{repo_slug}/test_results/` inside **at least one run folder** (flat `test_results/junit.xml` is ignored).

**Recommended:**

```
{repo_slug}/test_results/{pipeline}/{build_id}/junit.xml
{repo_slug}/test_results/{pipeline}/{build_id}/meta.json
```

**Also valid** (single run folder):

```
{repo_slug}/test_results/run-987/junit.xml
```

Deeper layouts (including an optional date segment) still work; the folder path under `test_results/` becomes the execution id.

| Placeholder | Example |
|-------------|---------|
| `{repo_slug}` | Workspace slug in Gitoza |
| `{pipeline}` | `nightly-api`, `pr-checks` |
| `{build_id}` | GitHub `run_id`, Azure `Build.BuildId` |

### Optional `meta.json`

```json
{
  "title": "Nightly API #42",
  "branch": "main",
  "commit_sha": "abc123def456",
  "ci_url": "https://github.com/org/repo/actions/runs/12345",
  "triggered_by": "schedule",
  "finished_at": "2024-06-01T02:15:00Z",
  "duration_sec": 320.5
}
```

---

## GitHub Actions

Prerequisites: AWS credentials (or compatible) as repository secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and variables for bucket/region. Configure the same bucket in Gitoza **Settings → Storage Sync** if you want **Import from Storage Sync**.

```yaml
name: Tests

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run tests
        run: |
          mkdir -p reports
          # Your test command; example:
          # pytest --junitxml=reports/junit.xml

      - name: Upload JUnit to storage
        if: always()
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          AWS_DEFAULT_REGION: ${{ vars.AWS_REGION }}
          BUCKET: ${{ vars.S3_BUCKET }}
          REPO_SLUG: my-workspace-slug
          PIPELINE: pr-checks
          BUILD_ID: ${{ github.run_id }}
        run: |
          PREFIX="${REPO_SLUG}/test_results/${PIPELINE}/${BUILD_ID}"
          echo "{\"branch\":\"${{ github.ref_name }}\",\"commit_sha\":\"${{ github.sha }}\",\"ci_url\":\"${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}\"}" > meta.json
          aws s3 cp reports/junit.xml "s3://${BUCKET}/${PREFIX}/junit.xml"
          aws s3 cp meta.json "s3://${BUCKET}/${PREFIX}/meta.json"
```

If your bucket uses a team prefix (same as image sync), include it in the key, e.g. `team-assets/${REPO_SLUG}/test_results/...`.

---

## Azure Pipelines

```yaml
trigger:
  - main

pool:
  vmImage: ubuntu-latest

variables:
  repoSlug: my-workspace-slug
  pipelineName: pr-checks

steps:
  - script: |
      mkdir -p reports
      # dotnet test --logger "trx;LogFileName=results.trx"
      # or publish JUnit from your test runner into reports/junit.xml
    displayName: Run tests

  - task: AmazonWebServices.aws-vsts-tools.S3Upload.S3Upload@1
    condition: always()
    inputs:
      awsCredentials: 'MyAwsServiceConnection'
      regionName: 'eu-central-1'
      bucketName: 'my-bucket'
      sourceFolder: 'reports'
      globExpressions: 'junit.xml'
      targetFolder: '$(repoSlug)/test_results/$(pipelineName)/$(Build.BuildId)'
    displayName: Upload JUnit
```

For Azure, set `build_id` to `$(Build.BuildId)`. Upload `meta.json` with a similar `aws s3 cp` or Azure CLI step.

---

## Local shared folder

When `provider_type` is `local_path`, copy files into:

```
{local_assets_path}/{repo_slug}/test_results/{pipeline}/{build_id}/junit.xml
```

Ensure the folder is readable from machines running Gitoza. Test Results will auto-open that `test_results` directory when no custom folder was saved yet.

---

## Migration from older Test Automation

| Previous setup | What happens now |
|----------------|------------------|
| Local Storage Sync with `…/{slug}/test_results/` | That path is used automatically until you pick another folder |
| S3 + previous Refresh/cache | Defaults to `~/.gitoza/test_results_cache/{slug}/`; use **Import from Storage Sync** to refresh |
| No Storage Sync | **Open folder…** on any local JUnit tree |

Storage Sync remains the team setting for CI uploads and image assets; it is no longer required to open the Test Results page.
