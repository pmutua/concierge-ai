# Concierge AI — Infrastructure Makefile
# Usage: cd infra && make <target>

SHELL := /bin/bash
.DEFAULT_GOAL := help

# ---------------------------------------------------------------------------
# Variables
# ---------------------------------------------------------------------------
ENV           ?= staging
TFVARS_FILE   ?= $(ENV).tfvars
TF            := terraform

# ---------------------------------------------------------------------------
# Targets
# ---------------------------------------------------------------------------

.PHONY: help init plan apply destroy fmt validate output secrets

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

init: ## Initialize Terraform (downloads providers)
	$(TF) init

workspace: ## Create and select workspace for ENV
	$(TF) workspace new $(ENV) 2>/dev/null || true
	$(TF) workspace select $(ENV)

fmt: ## Format all .tf files
	$(TF) fmt -recursive

validate: ## Validate configuration syntax
	$(TF) validate

plan: validate ## Plan changes for $ENV
	$(TF) plan -var-file=$(TFVARS_FILE) -out=tfplan

apply: ## Apply the saved plan
	$(TF) apply tfplan

apply-auto: validate ## Plan + apply without saved plan (CI mode)
	$(TF) apply -var-file=$(TFVARS_FILE) -auto-approve

destroy: ## Destroy all resources for $ENV (DANGEROUS)
	@echo "⚠️  This will DESTROY all Cloudflare resources for $(ENV)!"
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ] || exit 1
	$(TF) destroy -var-file=$(TFVARS_FILE)

output: ## Show current outputs
	$(TF) output

output-json: ## Show outputs as JSON (for scripts)
	$(TF) output -json

secrets: ## Set worker secrets via wrangler (interactive)
	@echo "Setting secrets for worker..."
	cd ../packages/worker && \
		npx wrangler secret put WHATSAPP_VERIFY_TOKEN && \
		npx wrangler secret put WHATSAPP_API_TOKEN && \
		npx wrangler secret put CONCIERGE_INTERNAL_SECRET && \
		npx wrangler secret put LANGOPAY_A2A_SECRET && \
		npx wrangler secret put CF_ACCESS_TEAM_DOMAIN && \
		npx wrangler secret put CF_ACCESS_AUD
	@echo "✓ All secrets set"

wrangler-ids: output-json ## Print wrangler.jsonc resource IDs from terraform output
	@echo ""
	@echo "┌──────────────────────────────────────────────────┐"
	@echo "│  Copy these into packages/worker/wrangler.jsonc  │"
	@echo "├──────────────────────────────────────────────────┤"
	@$(TF) output -json | python3 -c "import json,sys;o=json.load(sys.stdin);[print(f'│  {k}: {v[\"value\"]}') for k,v in o.items() if k.endswith('_id') or k.endswith('_name')]"
	@echo "└──────────────────────────────────────────────────┘"

inject: ## Auto-patch wrangler.jsonc with terraform output IDs
	bash scripts/inject-tf-outputs.sh

deploy: inject ## Full deploy: inject IDs → migrate D1 → deploy worker
	cd ../packages/worker && npx wrangler d1 migrations apply concierge-platform --remote
	cd ../packages/worker && npx wrangler deploy

clean: ## Remove local terraform state and plan files
	rm -f tfplan
	rm -rf .terraform/modules

# ---------------------------------------------------------------------------
# Composite targets
# ---------------------------------------------------------------------------

staging: ## Full staging deploy: init → workspace → plan → apply
	$(MAKE) init
	$(MAKE) workspace ENV=staging
	$(MAKE) plan ENV=staging
	$(MAKE) apply

production: ## Full production deploy (with confirmation)
	$(MAKE) init
	$(MAKE) workspace ENV=production
	$(MAKE) plan ENV=production
	@echo ""
	@read -p "Apply production plan? Type 'yes': " confirm && [ "$$confirm" = "yes" ] || exit 1
	$(MAKE) apply
