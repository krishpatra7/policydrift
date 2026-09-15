"""Force the stub LLM provider for the whole test session, regardless of what
LLM_PROVIDER is set to in the developer's local .env. Must run before any test
module imports app.main (which caches Settings via get_settings()'s
lru_cache), so this is plain module-level code, not a fixture.
"""

import os

os.environ["LLM_PROVIDER"] = "stub"
