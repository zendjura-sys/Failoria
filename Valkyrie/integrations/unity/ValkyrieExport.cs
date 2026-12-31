// Place in Assets/Editor. Exports selected SpriteRenderer bounds, not source textures.
using System;
using System.IO;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

public static class ValkyrieExport {
    [Serializable] class SpriteData {
        public float w, h;
        public string color;
    }
    [Serializable] class Entity {
        public string id;
        public float x, y;
        public SpriteData sprite;
    }
    [Serializable] class Module {
        public int api = 1;
        public List<Entity> entities = new List<Entity>();
    }
    [MenuItem("Tools/Valkyrie/Export selected sprite bounds")]
    static void Export() {
        var module = new Module();
        var ids = new HashSet<string>();
        foreach (var go in Selection.gameObjects) {
            var sr = go.GetComponent<SpriteRenderer>();
            if (!sr || !sr.sprite) continue;
            var b = sr.bounds;
            if (String.IsNullOrWhiteSpace(go.name) || !ids.Add(go.name))
                throw new InvalidOperationException("Use unique non-empty names: " + go.name);
            module.entities.Add(new Entity {
                id = go.name, x = 640 + b.min.x * 100, y = 360 - b.max.y * 100,
                sprite = new SpriteData {w = b.size.x * 100, h = b.size.y * 100,
                    color = ColorUtility.ToHtmlStringRGB(sr.color)}
            });
        }
        if (ids.Count < 1 || ids.Count > 512)
            throw new InvalidOperationException("Select 1 to 512 sprite objects");
        var path = EditorUtility.SaveFilePanel("Valkyrie", "", "unity", "json");
        if (!String.IsNullOrEmpty(path)) File.WriteAllText(path, JsonUtility.ToJson(module, true));
    }
}
