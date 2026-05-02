#!/usr/bin/env python3
"""Stop hook: remind Codex to run verification before finishing."""
import json
import sys

def main():
    data = json.loads(sys.stdin.read())
    
    # Only trigger on first stop (not on continuation)
    if data.get("stop_hook_active", False):
        # Already continued once — let it finish
        json.dump({}, sys.stdout)
        return

    last_msg = data.get("last_assistant_message", "") or ""
    
    # If the assistant already ran verification, let it stop
    verification_signals = [
        "all 112 tests",
        "tests pass",
        "typecheck",
        "exit 0",
        "npm test",
        "tsc --noEmit",
        "no errors",
        "0 errors"
    ]
    
    if any(signal in last_msg.lower() for signal in verification_signals):
        json.dump({}, sys.stdout)
        return

    # Otherwise, remind to verify
    json.dump({
        "decision": "block",
        "reason": (
            "Before finishing, run the verification gate:\n"
            "1. npm run typecheck --workspace=@concierge/worker\n"
            "2. npm run typecheck --workspace=@concierge/ui\n"
            "3. npm test --workspace=@concierge/worker\n"
            "All must exit 0. Fix any failures before committing.\n\n"
            "If implementing a CAPSTONE_SPEC.md task, also verify:\n"
            "- Task Verification commands pass\n"
            "- Task Constraints are respected\n"
            "- Task Output files exist and are correct"
        )
    }, sys.stdout)

if __name__ == "__main__":
    main()
