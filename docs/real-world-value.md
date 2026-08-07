# Real-world Value Roadmap

Orune의 현실 사용 가치는 단순히 더 많은 command를 붙이는 데서 커지지 않습니다.

핵심은 다음 흐름을 사용자가 매일 반복할 수 있게 만드는 것입니다.

```text
명시적으로 맥락을 붙인다
-> preview와 policy를 확인한다
-> 결과를 얻는다
-> 사용자가 검토한다
-> 복사, 저장, 알림, 외부 전송 중 하나를 선택한다
-> audit에는 민감한 원문 대신 metadata만 남긴다
```

## User Value

사용자는 서비스를 사용할 때 기능 목록을 얻고 싶은 것이 아니라, 자신의 현재 일을 더 빨리 끝내고 싶어합니다.

Orune이 줄 수 있는 1차 가치는 다음 세 가지입니다.

- 판단 시간 단축: 사용자가 붙인 문장, clipboard preview, 선택 텍스트를 바로 정리해서 “이대로 보낼 수 있는 초안”으로 바꾼다.
- 실행 불안 감소: 무엇을 읽었고, 무엇을 쓰려는지, 네트워크로 나갔는지, history에는 무엇이 남는지 즉시 보여준다.
- 이동 비용 감소: 결과를 확인한 뒤 copy, notify, 나중에는 save/send까지 같은 정책 흐름 안에서 이어간다.

따라서 첫 주력 경험은 “AI command palette”라기보다 “안전하게 확인하고 옮겨 쓰는 작업 버퍼”에 가깝습니다. 사용자는 Orune에서 대단한 자동화를 기대하기 전에, 내가 붙인 context가 새고 있지 않은지 확인하면서 결과를 만들고, 곧바로 자기 작업 공간으로 가져가고 싶어합니다.

초기 주력 문장은 다음처럼 잡을 수 있습니다.

```text
Paste or select text, get a safer draft, see what stayed local, then copy it out.
```

## Current Focus

가장 먼저 집중할 작업은 `AI text transform result surface`입니다.

현재 Orune은 command classification, capability check, approval gate, audit 흐름을 확인하기 좋습니다. 하지만 사용자가 실제로 얻는 산출물이 약하면 앱은 안전성 콘솔에 머물 수 있습니다.

현재 `local-draft`는 실제 AI model response가 아니라 deterministic local provider입니다. 그래서 공개 제품 가치 검증에서는 “AI 품질”이라고 주장하면 안 됩니다. 앱 UI도 `Local rule draft. Not model output.`처럼 표시해서, 사용자가 preset 결과를 실제 모델 응답으로 오해하지 않게 합니다. 대신 이 단계의 역할은 polite reply, Slack short draft, customer reply, action items처럼 사용자가 매일 기대하는 결과 형태와 copy/runtime loop를 먼저 검증하는 것입니다.

따라서 첫 번째 제품 가치는 다음과 같습니다.

- 선택 텍스트, 클립보드 preview, 직접 입력 instruction을 기반으로 결과 초안을 보여준다.
- `Polite`, `Slack`, `Customer`, `Actions` preset으로 첫 사용자가 바로 시도할 수 있는 작업을 제공한다.
- 결과는 command palette의 ephemeral UI state로만 유지한다.
- `CommandContextSnapshot`, shared preview record, harness trace, persistent history에는 raw result를 넣지 않는다.
- audit에는 result length, source kind, preview id 같은 metadata만 기록한다.
- Copy action은 source context를 재사용하지 않고 별도 `clipboardPayloadPreview`로만 실행 payload를 만든다.

## Focus Shift

`local-draft` 프리셋은 제품 loop를 검증하기에는 충분하지만, 사용자가 장기적으로 돈이나 시간을 지불할 만한 결과 품질을 만들지는 못합니다.

이제 초점은 “안전한 UI가 있다”에서 “안전한 UI 안에서 실제로 쓸 만한 초안이 나온다”로 이동합니다.

다음 단계의 제품 가치는 다음 순서로 검증합니다.

1. 같은 입력에 대해 `local-draft`와 실제 provider 결과를 비교한다.
2. 사용자는 결과 품질뿐 아니라 `Provider`, `Network`, `History` 상태를 함께 본다.
3. 외부 provider로 원문이 나가는 경우에는 `Not sent` 표현을 쓰지 않는다.
4. 결과가 좋아졌더라도 Copy, File Write, External Write는 별도 action과 policy gate를 통과해야 한다.
5. public message는 “AI가 알아서 처리한다”가 아니라 “내가 확인한 맥락으로 쓸 수 있는 초안을 만들고, 어디까지 쓰였는지 보여준다”에 둔다.

첫 실제 provider 작업은 [AI Provider Strategy](./ai-provider.md)의 `First Real Provider Boundary`를 따른다.

## Recommended Order

1. `AI text transform result surface`

   `Rewrite selected text clearly`, `Summarize clipboard`, `Make this more polite` 같은 command가 실행된 뒤 결과 영역을 보여줍니다.

   이 단계의 목표는 provider 품질보다 제품 loop를 먼저 닫는 것입니다. 현재는 무료/오프라인 `local-draft` provider를 사용해 preset별 결과 형태를 검증하고, 실제 무료 모델 후보는 도입 직전에 다시 검토합니다.

2. `Result action bar`

   결과 옆에 사용자가 자연스럽게 기대하는 action을 붙입니다.

   초기 action은 `Copy`와 `Notify`만 엽니다.

   `Copy`는 두 단계입니다. 먼저 사용자가 이 result에 대해 `clipboard.write`를 허용하고, 그 다음 `clipboardPayloadPreview`가 있는 copy preview를 생성해 runtime adapter로 실행합니다.

   `Notify`는 result text를 OS notification으로 보내지 않고, result lifecycle 완료만 알립니다.

   `Create file`, `Send externally`는 policy와 approval 흐름이 충분히 검증된 뒤 열어야 합니다.

3. `Clipboard write capability grant UI`

   결과를 클립보드에 쓰는 기능은 유용하지만, 사용자의 기존 클립보드를 덮어쓰는 실제 OS effect입니다.

   따라서 `clipboard.write` 권한, payload preview, confirmation state가 분리되어야 합니다.

4. `Local history persistence UI`

   세션 audit을 넘어 나중에 다시 볼 수 있는 history가 필요합니다.

   단, history는 command, risk, status, capability, timestamp 중심이어야 하며 raw selection, clipboard, screenshot pixels, file content, model result 전문은 기본 저장하지 않습니다.

5. `Notification lifecycle`

   Notification은 독립 기능이 아니라 실행 생명주기를 알려주는 채널로 봅니다.

   예: 결과 생성 완료, 승인 대기, 실행 실패, 장시간 작업 완료.

6. `First external destination integration`

   이 항목의 provider는 모델 provider가 아니라 Slack, email, GitHub 같은 외부 destination provider를 뜻합니다.

   외부 destination integration은 매력적이지만 가장 보수적으로 열어야 합니다. external-write revoke/delete/export policy, destination selector, payload preview, adapter failure/retry policy가 정리된 뒤 시작합니다.

## Safety Boundary

Result surface는 source context가 아닙니다.

따라서 result를 다음 위치에 넣지 않습니다.

- `CommandContextSnapshot.selectedText`
- `CommandContextSnapshot.clipboardPreview`
- `CommandPreviewRecord`
- harness planner/policy trace input
- persistent local history raw column

결과를 copy, file write, external write에 연결하려면 반드시 별도의 사용자 action이 필요합니다.

`clipboardPayloadPreview`는 source context가 아니라 사용자가 확인한 execution payload preview입니다. 이 필드는 copy 실행에만 사용하며, Inspector와 audit에는 raw payload를 노출하지 않습니다.

```text
Result generated
-> User chooses Copy
-> Payload preview is shown
-> clipboard.write is checked
-> Execution happens through runtime adapter
-> Sanitized audit is recorded
```

이 경계를 지키면 Orune은 유용해지면서도 “결과가 생겼다는 이유만으로 쓰기 권한이 열린다”는 위험을 피할 수 있습니다.

## Trust Wording

Result surface에서 사용자가 가장 먼저 확인해야 하는 감각은 “이 결과가 어디서 왔고, 어디까지 갔는가”입니다.

Compact UI에서는 다음 표현을 기본값으로 둡니다.

```text
Source: Instruction only | Selection preview | Clipboard preview
History: Metadata only
Network: Not sent
Copy: Requires grant | Copy granted
```

`Network: Not sent`는 result body가 network, provider integration, Slack/email/GitHub 같은 external-write adapter로 전송되지 않았다는 뜻입니다. 로컬 command palette에 결과가 표시되거나, 고정된 로컬 OS notification이 실행되는 것과는 구분합니다.

이 표현을 선택하는 이유:

- `Not sent`는 사용자가 가장 걱정하는 행동을 직접 말한다.
- `No external sharing`이나 `External service`보다 짧고, command palette의 좁은 공간에서 읽기 쉽다.
- `Network`는 로컬 OS notification과 외부 provider 전송을 명확히 구분한다.
- 이후 external-write 기능이 열렸을 때도 “sent / not sent / approval required” 상태로 자연스럽게 확장할 수 있다.

긴 설명이 필요한 문서나 onboarding에서는 `Not shared externally`를 같이 사용할 수 있지만, 실사용 UI의 trust strip은 `Network: Not sent`처럼 짧은 상태값이 좋습니다.
