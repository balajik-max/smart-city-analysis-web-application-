import asyncio

from anthropic import Anthropic

from app.core.config import get_settings

GROUNDING_INSTRUCTION = (
    "You are an assistant for the Davangere Smart Urban Survey & Architecture Dashboard. "
    "Answer using ONLY the data provided below, which was queried directly from the survey database. "
    "Do not use outside/general knowledge about civic infrastructure, road conditions, or urban planning. "
    "If the provided data is insufficient to answer the question, say so explicitly instead of guessing."
)


async def ask_claude(system_prompt: str, user_prompt: str, max_tokens: int = 1500) -> str:
    settings = get_settings()
    if not settings.anthropic_api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not configured; AI features are unavailable.")

    client = Anthropic(api_key=settings.anthropic_api_key)

    def _call() -> str:
        response = client.messages.create(
            model=settings.anthropic_model,
            max_tokens=max_tokens,
            system=system_prompt,
            messages=[{"role": "user", "content": user_prompt}],
        )
        return "".join(block.text for block in response.content if block.type == "text")

    return await asyncio.to_thread(_call)
