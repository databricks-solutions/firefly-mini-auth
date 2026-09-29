terraform {
  required_version = ">= 1.6"

  required_providers {
    databricks = {
      source = "databricks/databricks"
      # TODO: pin the EXACT version once verified. This config uses resources
      # that only exist in recent provider releases:
      #   - databricks_service_principal_federation_policy
      #   - databricks_postgres_project / _branch / _endpoint / _role
      #     (Lakebase Autoscaling; new instances are Autoscaling as of 2026-03-12)
      # Confirm your pinned version exposes all of the above before apply.
      version = "~> 1.0"
    }
  }
}
