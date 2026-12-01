#!/usr/bin/env python3
"""Sunhyeong HQ · 라이브 오피스
GitHub 이슈(회의실 요청) → state.json 반영

대시보드 회의실에서 "@바드리 ..." 제목으로 이슈를 만들면
그 이슈가 state.json 의 requests 목록에 접수됩니다.
처리 결과는 state.json 의 requests[].status / reply 를 고쳐 남깁니다.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STATE_PATH = os.path.join(BASE, "state.json")


def kst_now():
    return datetime.now(KST).isoformat(timespec="seconds")


def clean_text(body):
    """대시보드가 본문 끝에 붙인 꼬리표(--- 아래)를 떼어 냅니다."""
    return body.split("\n---\n")[0].strip()


def main():
    number = (os.environ.get("ISSUE_NUMBER") or "").strip()
    if not number:
        print("ISSUE_NUMBER is required", file=sys.stderr)
        return 1

    title = os.environ.get("ISSUE_TITLE", "")
    body = os.environ.get("ISSUE_BODY", "") or ""
    url = os.environ.get("ISSUE_URL", "")
    author = os.environ.get("ISSUE_AUTHOR", "이순형")
    event = os.environ.get("ISSUE_EVENT", "opened")

    text = clean_text(body) or title.replace("@바드리", "").strip()
    req_id = f"issue-{number}"

    with open(STATE_PATH, encoding="utf-8") as f:
        state = json.load(f)

    requests = state.get("requests") or []
    index = next((i for i, r in enumerate(requests) if r.get("id") == req_id), None)
    prev = requests[index] if index is not None else {}

    if event == "closed":
        status = "완료"
    elif event == "reopened":
        status = "접수"
    else:
        # 바드리가 적어 둔 진행 상태(진행 중 등)는 유지합니다.
        status = prev.get("status") or "접수"

    entry = {
        "id": req_id,
        "issue_number": int(number),
        "from": author,
        "at": prev.get("at") or kst_now(),
        "text": text,
        "status": status,
        "reply": prev.get("reply", ""),
        "issue": url,
    }

    if index is not None:
        requests[index] = {**prev, **entry}
    else:
        requests.insert(0, entry)

    state["requests"] = requests
    state["updated_at"] = kst_now()
    state["updated_by"] = "바드리 (요청 자동 접수)"

    with open(STATE_PATH, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print(f"state.json ← issue #{number} ({'갱신' if index is not None else '추가'}) · {status}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
