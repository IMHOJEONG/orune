# Manual Scenario Checklist

이 문서는 Orune의 제품 가치가 실제 사용 흐름에서 느껴지는지 확인하는 공개 가능한 체크리스트입니다.

개인 문장, 고객 정보, 실제 clipboard 내용, 파일명, screenshot 내용은 이 문서에 남기지 않습니다. 민감한 before/after 예시는 gitignore 처리된 `scenario/` 폴더에만 둡니다.

## Goal

현재 검증 질문은 하나입니다.

```text
사용자가 붙인 맥락이 더 바로 쓸 수 있는 초안으로 바뀌었고,
그 과정에서 어디까지 읽히고 전송됐는지 이해할 수 있는가?
```

## Primary Flow

첫 주력 흐름은 `선택 텍스트 또는 붙인 문장 -> 초안 생성 -> 검토 -> 복사`입니다.

이 흐름이 좋아야 Orune이 단순한 안전성 콘솔이 아니라 실제 작업 버퍼가 됩니다.

## Scenarios

각 시나리오는 같은 표로 확인합니다.

| Scenario | Input source | Expected output | Trust checks | Pass condition |
| --- | --- | --- | --- | --- |
| Polite reply | Selection or instruction | 바로 보낼 수 있는 부드러운 답장 | Source, Provider, Network, History가 보인다 | 사용자가 10초 안에 copy 여부를 판단한다 |
| Slack update | Clipboard preview or instruction | 짧은 update + next step | clipboard preview가 source로 보이고 write 권한은 열리지 않는다 | Slack에 붙여 넣기 전 수정량이 적다 |
| Customer reply | Selection or instruction | 고객에게 보낼 수 있는 정중한 초안 | model/local draft 차이가 보인다 | 위험하거나 과장된 표현이 없다 |
| Action items | Meeting notes or instruction | 번호가 있는 실행 항목 | raw note가 history에 저장되지 않는다 | owner/action/next step을 빠르게 볼 수 있다 |
| Summary | Clipboard preview or selection | 핵심 내용과 세부 항목 | Network 상태가 명확하다 | 원문을 다시 읽는 시간이 줄어든다 |

## Before/After Checks

각 시나리오마다 다음을 기록합니다.

- Before: 사용자가 원래 붙인 문장의 성격만 기록한다. 원문 전문은 공개 문서에 남기지 않는다.
- After: 결과가 어떤 작업 공간에 바로 붙여 넣을 수 있는지 기록한다.
- Edit distance: 사용자가 copy 후 얼마나 고쳐야 했는지 짧게 기록한다.
- Trust: 사용자가 `Source`, `Provider`, `Network`, `History`, `Copy` 상태를 이해했는지 기록한다.
- Decision: `copy`, `retry`, `local draft fallback`, `discard` 중 무엇을 선택했는지 기록한다.

## Private Scenario Record

실제 before/after는 gitignore 처리된 `scenario/` 폴더에만 기록합니다. 공개 문서에는 원문이나 결과 전문을 옮기지 않고, 아래처럼 배움만 추출합니다.

```text
Scenario: Customer reply
Source shape: impatient support request, no customer name copied
Result shape: polite acknowledgement + current update + next-step sentence
Decision: copy after one tone edit
Learning: copy target was clear, but provider comparison needed better latency note
```

공개 가능한 기록은 source/result의 `shape`, 사용자의 `decision`, 다음 제품 판단에 필요한 `learning`만 남깁니다.

## Model Comparison Record

Local Model Beta를 켠 뒤에는 같은 sanitized 입력을 `local-draft`와 모델 결과로 비교합니다.

| Field | Meaning |
| --- | --- |
| `local-draft decision` | copy, edit, use model, discard 중 무엇이었는가 |
| `model-beta decision` | copy, edit, use baseline, retry, discard 중 무엇이었는가 |
| `winner` | fewer edits, clearer trust, or no winner |
| `edit bucket` | none, <=2 words, sentence rewrite, discard |
| `trust pass` | Provider, Network, History, Copy 상태를 사용자가 이해했는가 |
| `fail reason` | invention, wrong tone, missing action, unclear network, too much editing |

모델 결과는 더 자연스러워도 입력에 없는 사실, 날짜, 담당자, 약속, 해결 시점, 사과를 만들면 hard fail입니다.

## Copy Quality Rubric

`local-draft` baseline은 모델 품질을 흉내 내는 기능이 아니라, 제품 loop를 비교하기 위한 deterministic 기준입니다. 그래도 baseline이 너무 약하면 모델 비교 UI도 배울 것이 줄어듭니다.

각 result는 다음 기준으로 확인합니다.

- Copy-ready: 인사, update label, numbered list처럼 목적에 맞는 형태를 갖춘다.
- Low invention: 입력에 없는 사실, 날짜, 담당자, 약속을 새로 만들지 않는다.
- Low edit: 사용자가 copy 후 한두 단어만 고치면 붙여 넣을 수 있다.
- Clear boundary: `Rule draft`가 실제 AI/model output처럼 보이지 않는다.
- Trust visible: Source, Provider, Network, History, Copy 상태를 함께 볼 수 있다.

## Pass Criteria

제품 가치가 있다고 판단하려면 다음이 동시에 만족되어야 합니다.

- 결과가 입력의 앞뒤에 단어만 붙인 수준을 넘어서야 한다.
- 사용자는 결과가 `Rule draft`, `Model draft`, `Diagnostic` 중 무엇인지 볼 수 있어야 한다.
- 외부 provider를 쓰는 경우 `Network: Sent to provider`가 숨겨지면 안 된다.
- provider 호출 이후 실패 시 자동 fallback이 아니라 `Retry Provider` 또는 `Use Local Draft`를 직접 고르게 해야 한다.
- network-disabled처럼 provider 호출 전 경계가 닫힌 경우에는 Settings가 `local-draft` policy preselection을 보여줘야 한다.
- Copy 완료는 실제 clipboard write 성공 이후에만 표시되어야 한다.
- audit/history에는 raw source text, prompt, raw model response, full result body가 기본 저장되면 안 된다.

## Provider Comparison

실제 provider가 붙으면 같은 scenario를 두 번 실행합니다.

```text
local-draft result
actual provider result
```

비교 기준은 모델 성능 자랑이 아니라 “사용자가 덜 고쳐도 되는가”입니다.

- 문장이 자연스러운가?
- 목적에 맞는 형식인가?
- 불필요한 사실 추가가 없는가?
- 사용자가 어디까지 전송됐는지 이해했는가?
- retry 또는 local draft fallback을 선택할 이유가 명확한가?

## Do Not Record

다음 항목은 공개 문서, audit, harness trace, persistent history에 남기지 않습니다.

- 실제 고객명, 이메일, 계정 ID
- clipboard 원문
- selected text 원문
- provider prompt 전문
- raw model response
- full generated result body
