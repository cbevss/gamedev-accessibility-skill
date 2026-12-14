// Target: Unity 6.3 LTS (6000.3) with UI Toolkit and Input System 1.14. Status: untested, written against the
// documented API (UnityEngine.Accessibility, InputActionRebindingExtensions).
// Integrate: add to a GameObject with a UIDocument whose root contains a Button named "start".
// The hierarchy is not built automatically from UI Toolkit: every focusable element needs a node and a screen frame.
using UnityEngine;
using UnityEngine.Accessibility;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

public class AccessibleMenu : MonoBehaviour
{
    const string BindingsKey = "bindings";

    [SerializeField] UIDocument document;
    [SerializeField] InputActionAsset actions;

    Button m_Start;
    AccessibilityHierarchy m_Hierarchy;
    AccessibilityNode m_StartNode;
    InputActionRebindingExtensions.RebindingOperation m_Rebind;

    void OnEnable()
    {
        m_Start = document.rootVisualElement.Q<Button>("start");
        m_Hierarchy = new AccessibilityHierarchy();
        m_StartNode = m_Hierarchy.AddNode(m_Start.text);
        m_StartNode.role = AccessibilityRole.Button;
        m_StartNode.invoked += OnNodeInvoked;
        m_Start.RegisterCallback<GeometryChangedEvent>(OnGeometryChanged);

        AssistiveSupport.screenReaderStatusChanged += OnScreenReaderChanged;
        // The property is set to null by Unity when the user turns the screen reader off.
        if (AssistiveSupport.isScreenReaderEnabled)
            AssistiveSupport.activeHierarchy = m_Hierarchy;

        LoadBindings();
    }

    void OnDisable()
    {
        AssistiveSupport.screenReaderStatusChanged -= OnScreenReaderChanged;
        if (AssistiveSupport.activeHierarchy == m_Hierarchy)
            AssistiveSupport.activeHierarchy = null;
        m_StartNode.invoked -= OnNodeInvoked;
        m_Start.UnregisterCallback<GeometryChangedEvent>(OnGeometryChanged);
        m_Rebind?.Dispose();
        m_Rebind = null;
    }

    void OnScreenReaderChanged(bool enabled)
    {
        if (enabled)
            AssistiveSupport.activeHierarchy = m_Hierarchy;
    }

    void OnNodeInvoked()
    {
        // The screen reader's activate gesture: route it through the same path as a click.
        using var submit = NavigationSubmitEvent.GetPooled();
        submit.target = m_Start;
        m_Start.SendEvent(submit);
    }

    void OnGeometryChanged(GeometryChangedEvent evt)
    {
        // Frames are screen pixels; UI Toolkit works in points.
        float scale = m_Start.panel.scaledPixelsPerPoint;
        Rect world = m_Start.worldBound;
        m_StartNode.frame = new Rect(world.position * scale, world.size * scale);
    }

    /// <summary>Starts an interactive rebind of one binding. Cancel with Escape; the old binding is kept on cancel.</summary>
    public void BeginRebind(string actionName, int bindingIndex, System.Action<string> done)
    {
        InputAction action = actions.FindAction(actionName, throwIfNotFound: true);
        action.Disable(); // A rebind must not run while the action is enabled.
        m_Rebind?.Dispose();
        m_Rebind = action.PerformInteractiveRebinding()
            .WithTargetBinding(bindingIndex)
            .WithControlsExcluding("<Pointer>/delta")
            .WithControlsExcluding("<Pointer>/position")
            .WithCancelingThrough("<Keyboard>/escape")
            .OnComplete(op =>
            {
                string conflict = FindConflict(action, bindingIndex);
                if (conflict != null)
                    action.RemoveBindingOverride(bindingIndex); // Offer a swap in the UI instead of silently stealing.
                else
                    SaveBindings();
                op.Dispose();
                m_Rebind = null;
                action.Enable();
                done?.Invoke(conflict);
            })
            .OnCancel(op =>
            {
                op.Dispose();
                m_Rebind = null;
                action.Enable();
                done?.Invoke(null);
            })
            .Start();
    }

    string FindConflict(InputAction action, int bindingIndex)
    {
        string path = action.bindings[bindingIndex].effectivePath;
        foreach (InputAction other in actions)
        {
            if (other == action || other.actionMap != action.actionMap) continue;
            foreach (InputBinding b in other.bindings)
                if (b.effectivePath == path) return other.name;
        }
        return null;
    }

    void SaveBindings() => PlayerPrefs.SetString(BindingsKey, actions.SaveBindingOverridesAsJson());

    void LoadBindings()
    {
        string json = PlayerPrefs.GetString(BindingsKey, "");
        if (!string.IsNullOrEmpty(json))
            actions.LoadBindingOverridesFromJson(json);
    }

    /// <summary>Platform text scale, available on Android and iOS only; 1 elsewhere.</summary>
    public static float PlatformFontScale()
    {
#if UNITY_ANDROID || UNITY_IOS
        return AccessibilitySettings.fontScale;
#else
        return 1f;
#endif
    }
}
