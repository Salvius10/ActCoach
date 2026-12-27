import shutil
import subprocess


def run_gcloud(*arguments: str) -> str:
    gcloud_command = shutil.which("gcloud")
    if gcloud_command is None:
        raise RuntimeError("The gcloud command was not found")
    completed = subprocess.run([gcloud_command, *arguments, "--quiet"], capture_output=True, text=True)
    if completed.returncode != 0:
        raise RuntimeError(f"gcloud failed: {completed.stderr.strip()[:500]}")
    return completed.stdout.strip()


def require_free_project(project_id: str) -> None:
    billing_enabled = run_gcloud(
        "billing", "projects", "describe", project_id, "--format=value(billingEnabled)"
    )
    if billing_enabled != "False":
        raise RuntimeError(f"{project_id} is not confirmed as unbilled, so requests could cost money")


def read_api_key(project_id: str) -> str:
    key_names = run_gcloud(
        "services", "api-keys", "list", "--project", project_id, "--format=value(name)"
    ).splitlines()
    if len(key_names) != 1:
        raise RuntimeError(f"Expected one API key in {project_id}, found {len(key_names)}")
    return run_gcloud("services", "api-keys", "get-key-string", key_names[0], "--format=value(keyString)")
