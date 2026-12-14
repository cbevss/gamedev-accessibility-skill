# Engines

Versions checked on 2026-12-14: Unity 6.3 LTS (6000.3), Unreal Engine 5.9 documentation, Godot 4.8, current Bevy documentation on docs.rs, browsers through MDN. Every API named below was found on the cited page; anything not found is stated as unverified. Engine-neutral logic is in `examples/core`.

Contents: [Unity](#unity) · [Unreal](#unreal) · [Godot](#godot) · [Web and Three.js](#web-and-threejs) · [Bevy](#bevy) · [Native and other](#native-and-other)

## Unity

**Screen reader (Accessibility module, `UnityEngine.Accessibility`).**
- Enabled by default in 6000.3; documented screen readers: Android TalkBack, iOS VoiceOver, Windows Narrator, macOS VoiceOver. The manual says only the listed screen readers are covered and behaviour depends on platform, OS version and screen reader, so test each target. WebGL and consoles are not in the documented table: treat as unsupported until proven.
- You build the tree yourself: `new AccessibilityHierarchy()`, `AddNode(label)`, set `role` (`AccessibilityRole.Button`), `state` (`AccessibilityState.Disabled` or `None`), `frame` (screen pixels: multiply UI Toolkit `worldBound` by `panel.scaledPixelsPerPoint`), `hint`. Assign `AssistiveSupport.activeHierarchy`; Unity sets it to null when the screen reader is turned off, so re-assign from `AssistiveSupport.screenReaderStatusChanged`. `AssistiveSupport.isScreenReaderEnabled` reports state. Node events include `invoked`, `incremented`, `decremented`, `dismissed`, `scrolled`, `focusChanged`.
- The APIs are UI-system agnostic (UI Toolkit, uGUI, custom, 3D objects). The 6.5 manual notes that `invoked` was named `selected` before 6.3: check your version.
- A Unity community announcement titled "Native desktop screen reader support now available in Unity 6.3" is linked from the manual; its details were not read.
- `AccessibilitySettings` (font scale, bold text, closed captioning status and their change events) is documented for Android and iOS only.
- Colour: `VisionUtility.GetColorBlindSafePalette` exists in the same namespace.

**Input.** Input System package 1.14: `action.PerformInteractiveRebinding()` with `WithTargetBinding(index)`, `WithControlsExcluding("<Pointer>/delta")`, `WithCancelingThrough("<Keyboard>/escape")`, `OnComplete`, `OnCancel`, `Start()`, and `Dispose()` on the operation; persist with `SaveBindingOverridesAsJson` and `LoadBindingOverridesFromJson`, reset with `RemoveAllBindingOverrides`. Disable the action while rebinding. `examples/unity/AccessibleMenu.cs` combines these (untested). The legacy Input Manager has no runtime rebinding API: migrate before building a remapping UI.

**Captions.** No built-in caption system; build on UI Toolkit or uGUI text with a cue list driven by the audio clock (`AudioSource.time` or DSP time), localised through the Localization package or your own tables (confirm the package version for your project).

## Unreal

- **Screen reader.** Documented in "Supporting screen readers in Unreal Engine": third-party screen readers on Windows (the page names NVDA and JAWS) and VoiceOver on iOS, enabled with the console variable `Accessibility.Enable=1` in an engine or project config; accessibility code can be compiled out with `bCompileWithAccessibilitySupport` set to false. The page that was read labels this feature Experimental. UMG widgets have an Accessibility section in Details. Check the current page before promising platforms beyond those named.
- **Text to speech and Screen Reader plugins.** `TextToSpeech`, `ScreenReader` and `SlateScreenReader` plugins; the Slate plugin vocalises supported Slate and UMG widgets on focus and enables the other two automatically. The overview page states the TTS plugin supported English only at the time of reading: verify for your version. `UTextToSpeechEngineSubsystem` offers `SpeakOnChannel`, `StopSpeakingOnChannel`, `StopSpeakingOnAllChannels`, `IsSpeakingOnChannel`, `SetVolumeOnChannel`; a channel must be added and activated first (`AddDefaultChannel` or `AddCustomChannel`), and the page says it is not intended for long multi-sentence strings.
- **Input.** Enhanced Input: `UEnhancedInputUserSettings` is a `USaveGame` for user-changeable input settings (key mappings, sensitivities, accessibility settings), with key profiles (`GetCurrentKeyProfile`), `RegisterInputMappingContexts` and `ApplySettings`. The exact mapping call (`MapPlayerKey` and its argument struct) was not confirmed on a page: read the 5.9 class page before use.
- **Subtitles and colour vision.** Engine subtitle and daltonisation facilities were searched for and not confirmed on the pages fetched; none are claimed. Build a cue-driven widget as for other engines.
- No C++ example is shipped: signatures that could not be checked against the 5.9 pages were left out.

## Godot

Godot 4.8 (class reference XML for 4.8-stable):
- **Screen reader.** `AccessibilityServer` ("A server interface for screen reader support") is documented as implemented on Android, Linux, macOS and Windows; web and iOS are not listed. Elements are created automatically for each `Node`. Project settings: `accessibility/general/accessibility_support` (Auto, the default, processes updates only while an assistive app is active; Always Active; Disabled), `accessibility/general/accessibility_driver`, `accessibility/general/updates_per_second`. Use Always Active to test with inspection tools such as Accessibility Insights for Windows, Accessibility Inspector on macOS or AT-SPI Browser, which do not count as assistive apps. The class page has a "Compiling with AccessKit support" section for custom builds.
- **Control properties.** `Control.accessibility_name`, `accessibility_description`, `accessibility_live` (`AccessibilityServer.LIVE_OFF`, `LIVE_POLITE`, `LIVE_ASSERTIVE`), plus related-node arrays such as `accessibility_labeled_by_nodes`. Built-in `Control` nodes supply names and roles; custom-drawn controls need explicit names or custom elements (`DisplayServer.accessibility_create_element` and the `accessibility_update_set_*` family exist; many `accessibility_*` methods on `DisplayServer` are marked deprecated in favour of `AccessibilityServer`, but the OS-preference queries below were not marked).
- **OS preferences.** `DisplayServer.accessibility_screen_reader_active()` (Android, Linux, macOS, Windows), `accessibility_should_reduce_animation()` (Android, macOS, Windows; described as covering flashing, blinking and moving content), `accessibility_should_increase_contrast()` (Android, Linux GNOME, macOS, Windows), `accessibility_should_reduce_transparency()`. Each returns 1, 0 or -1 (unknown).
- **Text to speech.** `DisplayServer.tts_speak(text, voice, volume, pitch, rate, utterance_id, interrupt)`, `tts_is_speaking()` (Android, iOS, Web, Linux, macOS, Windows). SSML is accepted on Windows and Linux, engine and voice dependent: strip markup from untrusted text.
- **Input.** `InputMap.action_erase_events`, `action_add_event`, `action_has_event`; Godot has no built-in rebinding screen, build one as in `examples/godot/accessibility_settings.gd` (syntax-checked).
- **Text.** Use `Control` containers and theme font sizes with a scale factor; `Window.content_scale_factor` and stretch settings are the usual scaling levers (not re-verified on 4.8 pages here).

## Web and Three.js

- A `<canvas>` is one opaque element. Build UI as DOM (HTML overlay) with semantic elements, labels and focus order, or mirror canvas controls with real buttons (`mirrorControl`). Announce with `aria-live` regions (`Announcer`). WAI-ARIA details were not re-read for this skill; follow the ARIA Authoring Practices for widget patterns.
- Preferences: `prefers-reduced-motion` and `prefers-contrast` (values include `more`, `less`, `custom`) are CSS media features read in script with `matchMedia`; see `readPrefs`.
- Input: the Gamepad API and keyboard events feed the same action layer; use `KeyboardEvent.code` for layout-independent binding and `key` for display. Do not use `KeyboardEvent.keyCode`.
- Audio captions: drive from `AudioContext.currentTime` or the media element clock.
- Three.js r187 has no accessibility layer; everything above is application code. `examples/web/accessibleUi.ts` is type-checked, not browser-tested.
- WebGL post effects that flash (bloom pulses, lightning) go through the same limiter.

## Bevy

`bevy_a11y` provides `AccessibilityPlugin`, the `AccessibilityNode` component and the `AccessibilityRequested` and `ManageAccessibilityUpdates` resources, built on AccessKit; `bevy_ui` widgets expose nodes where implemented, and custom UI must add `AccessibilityNode` itself. The docs.rs page states the crate no longer re-exports AccessKit, so depend on `accesskit` at the matching version. The crate version read was "latest" on the read date; pin and check against your Bevy release. No Bevy example is shipped.

## Native and other

- Windows (UI Automation), macOS (NSAccessibility), Linux (AT-SPI) and mobile (Android accessibility nodes, UIAccessibility) are the underlying platform APIs; Unity's manual maps its node roles onto these. AccessKit (Rust) wraps several of them and is what Godot's server and Bevy build on, per their docs.
- Consoles: system-level text to speech, screen reader, colour correction, large text and platform accessibility settings exist on some consoles, and their APIs are under platform-holder agreements. No console API is described here. Use the platform-holder documentation and certification requirements for each target.
