# Security Contracts

## What We Learned

Orune의 안전성은 “사용자가 눌렀다” 하나로 끝나지 않는다. 사용자 액션, context snapshot, capability, previewId, approval state, audit metadata가 함께 맞아야 한다.

## Context Is Not Capability

context가 있다고 write 권한이 생기면 안 된다.

예:

- dropped file reference는 `file.read`만 준다.
- clipboard preview는 `clipboard.read`만 준다.
- selected text preview는 write capability를 주지 않는다.
- screenshot reference는 `screen.capture.user-selected`만 준다.

이 원칙 때문에 browser fallback도 명시 context가 들어오면 기본 write capability를 섞지 않게 바꿨다.

## Preview Is Not Execution

preview는 사용자에게 보여줄 판단 결과다. execution은 previewId를 통해 같은 판단 결과를 다시 검증한 뒤에만 가능하다.

현재 gate:

- blocked preview는 approve/execute 불가
- expired preview는 approve/execute 불가
- instruction mismatch는 execute 불가
- file-write/external-write는 approval 전 execute 불가

## Shortcut Is Not Permission

Global/local shortcut은 빠른 진입점일 뿐이다.

허용되는 것:

- Orune window show/focus
- Command Palette input focus
- `shortcut.open` audit metadata

금지되는 것:

- clipboard 자동 읽기
- selected text 자동 수집
- screenshot 자동 capture
- file reference 자동 attach
- shortcut만으로 capability 부여

따라서 shortcut 직후 preview를 생성하더라도 context snapshot은 비어 있어야 한다. 필요한 context는 사용자가 `Selection`, `Clipboard`, dropped file, `Screenshot` 액션을 명시적으로 수행한 뒤에만 붙는다.

## Capability UI Is Not Capability Grant

Capability UI는 현재 preview의 policy 판정을 설명하는 read-only surface다.

허용되는 것:

- 최신 preview command/risk/allowed/approval 상태 표시
- command가 요구하는 capability 표시
- missing capability 또는 approval-required 상태 표시
- shared capability contract를 source로 사용

금지되는 것:

- panel 렌더링만으로 capability 부여
- panel 렌더링 중 clipboard/file/selected text/screenshot context capture
- approval-required 상태를 execute-ready처럼 표시
- blocked preview에 approve/execute affordance 제공

따라서 PermissionPanel은 Command Palette가 만든 최신 preview를 읽고 해석할 뿐이다. Capability grant, approval, execution은 각각 context attach, preview policy, approval registry, execution gate를 통해서만 진행된다.

## Reference First, Pixels Later

screenshot은 아직 실제 pixels를 저장하지 않는다. 현재는 `Screenshot` 버튼으로 user-selected reference만 붙인다.

이 방식이 좋은 이유:

- 화면 캡처 권한을 열기 전에 policy flow를 먼저 검증할 수 있다.
- UI와 audit가 “reference only”임을 명확히 할 수 있다.
- 나중에 pixel capture adapter를 붙일 때 테스트할 gate가 이미 있다.

## Audit Stores Metadata, Not Source Content

현재 History/Audit panel은 session-local in-memory log다.

저장하는 것:

- event name
- status
- command
- risk
- previewId
- 짧은 detail label

저장하지 않는 것:

- clipboard 원문
- selected text 원문
- screenshot pixels
- file content
- preview reason에 민감정보가 섞였을 가능성이 있는 전문

## Next Security Questions

- persistent history에 file path를 저장할 것인가?
- local history retention/delete/export 정책은 무엇인가?
- actual macOS adapter가 실패했을 때 audit에는 무엇을 남길 것인가?
