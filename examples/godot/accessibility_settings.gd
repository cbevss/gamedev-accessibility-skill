# Target: Godot 4.8 (GDScript). Status: syntax-checked with gdparse, not run in the editor.
# Integrate: add as an autoload named "A11y". Call A11y.load_settings() at start; menus read A11y.reduce_motion etc.
# The OS queries return 1, 0 or -1 (unknown); treat unknown as "no preference" and keep the player's own setting.
extends Node

signal settings_changed

const PATH := "user://accessibility.cfg"
const ACTIONS := ["move_left", "move_right", "jump", "interact"]

var reduce_motion := false
var high_contrast := false
var text_scale := 1.0
var subtitles := true
var screen_reader_active := false


func load_settings() -> void:
	var cfg := ConfigFile.new()
	var err := cfg.load(PATH)
	# First run: take the OS preference as the default; afterwards the player's saved choice wins.
	var first_run := err != OK
	if first_run:
		reduce_motion = DisplayServer.accessibility_should_reduce_animation() == 1
		high_contrast = DisplayServer.accessibility_should_increase_contrast() == 1
	else:
		reduce_motion = cfg.get_value("view", "reduce_motion", false)
		high_contrast = cfg.get_value("view", "high_contrast", false)
		text_scale = clampf(float(cfg.get_value("view", "text_scale", 1.0)), 0.8, 2.0)
		subtitles = cfg.get_value("audio", "subtitles", true)
		_load_bindings(cfg)
	screen_reader_active = DisplayServer.accessibility_screen_reader_active() == 1
	settings_changed.emit()


func save_settings() -> Error:
	var cfg := ConfigFile.new()
	cfg.set_value("view", "reduce_motion", reduce_motion)
	cfg.set_value("view", "high_contrast", high_contrast)
	cfg.set_value("view", "text_scale", text_scale)
	cfg.set_value("audio", "subtitles", subtitles)
	for action in ACTIONS:
		var events: Array = []
		for ev in InputMap.action_get_events(action):
			events.append(ev)
		cfg.set_value("bindings", action, events)
	return cfg.save(PATH)


func _load_bindings(cfg: ConfigFile) -> void:
	for action in ACTIONS:
		if not InputMap.has_action(action) or not cfg.has_section_key("bindings", action):
			continue
		var saved = cfg.get_value("bindings", action)
		# Only accept an array of InputEvent resources; anything else keeps the project default.
		if typeof(saved) != TYPE_ARRAY:
			continue
		var events: Array[InputEvent] = []
		for ev in saved:
			if ev is InputEvent:
				events.append(ev)
		if events.is_empty():
			continue
		InputMap.action_erase_events(action)
		for ev in events:
			InputMap.action_add_event(action, ev)


## Returns the action that already uses this event, or "" if free. Call before applying a rebind.
func find_conflict(action: String, event: InputEvent) -> String:
	for other in ACTIONS:
		if other != action and InputMap.action_has_event(other, event):
			return other
	return ""


## Rebinds one action to a single event. With swap, the conflicting action receives the old event.
func rebind(action: String, event: InputEvent, swap: bool) -> bool:
	if not InputMap.has_action(action):
		return false
	var conflict := find_conflict(action, event)
	var old := InputMap.action_get_events(action)
	if conflict != "":
		InputMap.action_erase_event(conflict, event)
		if swap and not old.is_empty():
			InputMap.action_add_event(conflict, old[0])
	InputMap.action_erase_events(action)
	InputMap.action_add_event(action, event)
	settings_changed.emit()
	return true


## Marks a Label as a polite live region so a screen reader announces changes while focus is elsewhere.
func make_live_label(label: Label) -> void:
	label.accessibility_live = AccessibilityServer.LIVE_POLITE


## Name and description for a control that has no useful visible text, such as an icon button.
func name_control(control: Control, accessible_name: String, description := "") -> void:
	control.accessibility_name = accessible_name
	control.accessibility_description = description
