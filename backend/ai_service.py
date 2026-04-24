import os
import json
import math
from typing import List, Optional
from openai import OpenAI
from .config import OPENAI_API_KEY

client = OpenAI(api_key=OPENAI_API_KEY) if OPENAI_API_KEY and not OPENAI_API_KEY.startswith("sk-your") else None


# ─── Embedding helpers ────────────────────────────────────────────────────────

def get_embedding(text: str) -> Optional[List[float]]:
    if not client:
        return None
    try:
        response = client.embeddings.create(input=text, model="text-embedding-3-small")
        return response.data[0].embedding
    except Exception:
        return None


def cosine_similarity(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    mag_a = math.sqrt(sum(x * x for x in a))
    mag_b = math.sqrt(sum(x * x for x in b))
    if mag_a == 0 or mag_b == 0:
        return 0.0
    return dot / (mag_a * mag_b)


def find_top_chunks(query_embedding: List[float], chunks: list, top_k: int = 5) -> list:
    scored = []
    for chunk in chunks:
        emb = chunk.embedding
        if not emb:
            continue
        sim = cosine_similarity(query_embedding, emb)
        scored.append((sim, chunk))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [c for _, c in scored[:top_k]]


# ─── Assessment analysis ──────────────────────────────────────────────────────

def analyse_assessment(scores_by_category: dict, weak_areas: list, user_name: str) -> str:
    if not client:
        return _fallback_analysis(scores_by_category, weak_areas, user_name)

    prompt = f"""You are ARIA, an enthusiastic and friendly AI risk culture assistant for a bank.
Analyse the following knowledge assessment results for {user_name} and provide:
1. An encouraging personalised summary (2-3 sentences)
2. Their strongest areas
3. Their top 2-3 priority areas for improvement
4. Recommended learning actions (specific, practical)
Keep it warm, motivating and professional. Use bullet points.

Assessment scores by category: {json.dumps(scores_by_category)}
Weak areas (scored below 70%): {weak_areas}
"""
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=500
        )
        return response.choices[0].message.content
    except Exception:
        return _fallback_analysis(scores_by_category, weak_areas, user_name)


def _fallback_analysis(scores: dict, weak_areas: list, name: str) -> str:
    avg = sum(scores.values()) / len(scores) if scores else 0
    strong = [k for k, v in scores.items() if v >= 70]
    lines = [
        f"Hi {name}! Here's your personalised knowledge snapshot:",
        f"• Overall average score: {avg:.0f}%",
    ]
    if strong:
        lines.append(f"• Strong areas: {', '.join(strong)}")
    if weak_areas:
        lines.append(f"• Focus areas for improvement: {', '.join(weak_areas)}")
        lines.append("• Recommended: Review regulatory guidelines, attend compliance training sessions.")
    else:
        lines.append("• Excellent work — all areas are above threshold!")
    return "\n".join(lines)


# ─── Document Q&A ─────────────────────────────────────────────────────────────

def answer_from_documents(question: str, relevant_chunks: list, doc_titles: list) -> dict:
    if not relevant_chunks:
        return {
            "answer": "I couldn't find relevant information in the uploaded documents. Please make sure you've uploaded the relevant regulatory guidelines or policy documents.",
            "sources": []
        }

    context_parts = []
    sources = []
    for i, chunk in enumerate(relevant_chunks):
        context_parts.append(f"[Excerpt {i+1} from '{chunk.document.original_filename}']:\n{chunk.content}")
        src = chunk.document.original_filename
        if src not in sources:
            sources.append(src)

    context = "\n\n".join(context_parts)

    if not client:
        return {
            "answer": f"Based on your uploaded documents ({', '.join(sources)}), I found relevant sections. However, AI analysis requires a valid OpenAI API key to be configured. Please add your API key in the .env file.",
            "sources": sources
        }

    prompt = f"""You are ARIA, a precise and helpful banking compliance assistant.
Answer the following question using ONLY the provided document excerpts.
Always cite which document/excerpt you're referencing.
If the answer is not clearly found in the excerpts, say so honestly.

Question: {question}

Document Excerpts:
{context}
"""
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=800
        )
        return {
            "answer": response.choices[0].message.content,
            "sources": sources
        }
    except Exception as e:
        return {
            "answer": f"Error contacting AI: {str(e)}. Please check your API key.",
            "sources": sources
        }


# ─── General chat ─────────────────────────────────────────────────────────────

def aria_chat(messages: list, user_context: dict) -> str:
    system_prompt = f"""You are ARIA ({user_context.get('robot_name', 'ARIA')}), an enthusiastic, warm, and extremely knowledgeable AI assistant embedded in a banking risk culture platform.

Your personality: You are upbeat, encouraging, professional, and genuinely invested in helping {user_context.get('name', 'the user')} grow. You use friendly language, occasional emojis, and always keep responses concise and actionable.

Your expertise covers: banking regulations, compliance, risk management, AML/KYC, Basel III, GDPR, operational risk, and general banking best practices.

User profile:
- Name: {user_context.get('name', 'Unknown')}
- Department: {user_context.get('department', 'Banking')}
- Role: {user_context.get('role', 'Staff')}
- Weak areas from assessment: {user_context.get('weak_areas', [])}

Always be helpful, never make up regulatory facts. If unsure, say so and suggest checking official sources."""

    if not client:
        return "I'm ARIA, your banking AI assistant! To unlock my full conversational abilities, please configure your OpenAI API key in the .env file. I'm here to help with compliance, risk, tasks, and more! 🚀"

    try:
        full_messages = [{"role": "system", "content": system_prompt}] + messages
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=full_messages,
            max_tokens=600
        )
        return response.choices[0].message.content
    except Exception as e:
        return f"I encountered an error: {str(e)}. Please check your API configuration."


# ─── Task AI helper ───────────────────────────────────────────────────────────

def suggest_task_approach(task_title: str, task_description: str, priority: str) -> str:
    if not client:
        priority_tips = {
            "red": "This is HIGH PRIORITY. Address it immediately and allocate your best focus time.",
            "yellow": "This is MEDIUM PRIORITY. Schedule dedicated time today or tomorrow.",
            "green": "This is LOW PRIORITY. Batch it with similar tasks when convenient."
        }
        return f"Task: {task_title}\n{priority_tips.get(priority, '')}\n\nTip: Break this into smaller steps and tackle the most uncertain part first."

    prompt = f"""You are ARIA, a banking productivity assistant. For the following task, provide:
1. A brief smart approach (2-3 steps)
2. Any compliance/risk considerations if relevant
3. One time-saving tip

Task: {task_title}
Details: {task_description or 'No details provided'}
Priority: {priority.upper()}

Keep it concise (under 150 words). Be practical and encouraging."""

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=200
        )
        return response.choices[0].message.content
    except Exception:
        return f"Focus on '{task_title}' — start with the most critical step and document your progress."
