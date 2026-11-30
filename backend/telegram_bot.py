"""Optional remote control. Usage: TELEGRAM_TOKEN=xxx WS_ID=ws_xxx python telegram_bot.py (backend must be running)"""
import os, json, urllib.request
from telegram import Update
from telegram.ext import ApplicationBuilder, CommandHandler, ContextTypes
API = os.environ.get("API", "http://127.0.0.1:8000/api")
def call(path, method="GET"):
    return json.load(urllib.request.urlopen(urllib.request.Request(API + path, method=method), timeout=10))
async def status(u: Update, c: ContextTypes.DEFAULT_TYPE):
    s = call("/status"); await u.message.reply_text(f"Paused: {s['paused']} | Pending approvals: {s['pending']} | Scars: {s['scars']} | Memory hits: {s['memory_hits']}")
async def pending(u: Update, c: ContextTypes.DEFAULT_TYPE):
    ev = [e for e in call(f"/workspaces/{os.environ['WS_ID']}/events") if e["status"] == "pending" and e["approval_id"]]
    await u.message.reply_text("\n".join(f"{e['approval_id']}: {e['action']}" for e in ev[-5:]) or "Nothing pending")
async def approve(u: Update, c: ContextTypes.DEFAULT_TYPE): await u.message.reply_text(str(call(f"/approvals/{c.args[0]}/approve", "POST")))
async def reject(u: Update, c: ContextTypes.DEFAULT_TYPE): await u.message.reply_text(str(call(f"/approvals/{c.args[0]}/reject", "POST")))
async def pause(u: Update, c: ContextTypes.DEFAULT_TYPE): call("/pause", "POST"); await u.message.reply_text("Paused")
async def resume(u: Update, c: ContextTypes.DEFAULT_TYPE): call("/resume", "POST"); await u.message.reply_text("Resumed")
app = ApplicationBuilder().token(os.environ["TELEGRAM_TOKEN"]).build()
for n, f in dict(status=status, pending=pending, approve=approve, reject=reject, pause=pause, resume=resume).items(): app.add_handler(CommandHandler(n, f))
app.run_polling()
