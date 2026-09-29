# Introduction

I want to build a Nextjs application deployed on Vercel to showcase how to authenticate the application’s end users using Okta and then make calls to Databricks REST APIs on behalf of the end user.

This is a reference application. Keep the code extremely well organized and modular. I do not want long files.

The application end users do NOT exist in Databricks. The calls to Databricks need to be made using Workload Identity Federation for Service Principals.

# General Flow
- A login screen identical to Firefly Analytics.
- Integration with Okta for authentication.
- Logic in the application to determine the tenant the user has access to by querying the application Lakebase project.
- Treat the application as a workload and get OIDC token from Vercel. (https://vercel.com/docs/oidc/api)
- Exchange the token with Databricks for Application Admin Service Principal using oidc/v1/token token-exchange. (https://docs.databricks.com/aws/en/dev-tools/auth/oauth-federation-exchange?language=Connect).
- Use the returned access token as bearer token to read from the application Lakebase: user_tenant_rel and tenant_master tables. This determines which tenant the user has access to based on user_email. It also provides the tenant service principal’s client ID.
- Use token exchange to get an access token for tenant service principal.
- Show the user sum of sales by querying agg_sales in Unity Catalog using the service principal’s token.


# Environment Variables/Secrets
app_databricks_host
admin_sp_client_id
app_lakebase_project_details

# Application Lakebase Schema
tenant_master: tenant_id, tenant_name, tenant_sp_client_id
user_tenant_rel: user_email, tenant_id

# Unity Catalog
gold.agg_sales: tenant_id, sum_sales
gold.tenant_master

# Notes
- Use Databricks SDK as much as possible.
- When connecting to Lakebase, use connection pooling.
- Use OAuth with workload identity federation to connect to Lakebase (https://docs.databricks.com/aws/en/oltp/projects/authentication?language=Python+SDK) and querying Unity Catalog.
- Use drizzle ORM similar to Firefly Analytics.
- For managing the end user’s session, use Better-Auth similar to Firefly Analytics.
- I want to avoid having to manage token refresh for service principals in the application. Tell me if Databricks Connect can be used. If yes, this most probably needs a Python backend since Databricks Connect is not supported for Typescript. Keep this in mind for deploying on Vercel.
- Leverage Databricks Agent Skills for proper Databricks coding: https://developers.databricks.com/docs/tools/ai-tools/agent-skills
- You have access to the firefly-analytics-monorepo in this workspace.