package expo.modules.notificationcapture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * 고른 앱 목록과 아직 확인 안 한 알림. noBackupFilesDir 에 두어 자동 백업(클라우드)에 실리지 않는다.
 * 서비스와 모듈이 같은 프로세스에서 쓰므로 object 잠금으로 충분하다.
 */
object CaptureStore {
  private const val MAX_ITEMS = 200
  private const val DUP_WINDOW_MS = 10 * 60 * 1000L

  private fun file(ctx: Context) = File(ctx.noBackupFilesDir, "notification_capture.json")

  private fun read(ctx: Context): JSONObject =
    try { JSONObject(file(ctx).readText()) } catch (e: Exception) { JSONObject() }

  private fun write(ctx: Context, o: JSONObject) {
    val tmp = File(ctx.noBackupFilesDir, "notification_capture.tmp")
    tmp.writeText(o.toString())
    if (!tmp.renameTo(file(ctx))) file(ctx).writeText(o.toString())
  }

  @Synchronized
  fun allowed(ctx: Context): List<String> {
    val a = read(ctx).optJSONArray("allowed") ?: return emptyList()
    return (0 until a.length()).map { a.getString(it) }
  }

  @Synchronized
  fun setAllowed(ctx: Context, packages: List<String>) {
    val o = read(ctx)
    o.put("allowed", JSONArray(packages.distinct()))
    write(ctx, o)
  }

  @Synchronized
  fun add(ctx: Context, pkg: String, title: String, text: String, ts: Long) {
    val o = read(ctx)
    val items = o.optJSONArray("items") ?: JSONArray()
    // 같은 알림이 갱신돼 다시 오는 경우는 한 번만
    for (i in 0 until items.length()) {
      val it = items.getJSONObject(i)
      if (it.optString("pkg") == pkg && it.optString("title") == title && it.optString("text") == text && ts - it.optLong("ts") < DUP_WINDOW_MS) return
    }
    items.put(JSONObject().put("id", "$ts-${(pkg + title + text).hashCode()}").put("pkg", pkg).put("title", title).put("text", text).put("ts", ts))
    while (items.length() > MAX_ITEMS) items.remove(0)
    o.put("items", items)
    write(ctx, o)
  }

  @Synchronized
  fun items(ctx: Context): List<Map<String, Any>> {
    val a = read(ctx).optJSONArray("items") ?: return emptyList()
    return (0 until a.length()).map {
      val j = a.getJSONObject(it)
      mapOf("id" to j.optString("id"), "pkg" to j.optString("pkg"), "title" to j.optString("title"), "text" to j.optString("text"), "ts" to j.optLong("ts").toDouble())
    }
  }

  @Synchronized
  fun remove(ctx: Context, ids: List<String>) {
    val o = read(ctx)
    val a = o.optJSONArray("items") ?: return
    val kept = JSONArray()
    val drop = ids.toHashSet()
    for (i in 0 until a.length()) if (!drop.contains(a.getJSONObject(i).optString("id"))) kept.put(a.getJSONObject(i))
    o.put("items", kept)
    write(ctx, o)
  }
}
