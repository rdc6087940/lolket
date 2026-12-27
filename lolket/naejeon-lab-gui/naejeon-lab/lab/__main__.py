import sys
import traceback

try:
    from .cli import main
    main()
except SystemExit:
    raise
except BaseException:
    # pythonw(창 없음)로 실행되면 오류가 안 보이므로 파일로 남기고 알림창을 띄워요
    from pathlib import Path
    msg = traceback.format_exc()
    log = Path(__file__).resolve().parent.parent / "gui_error.log"
    try:
        log.write_text(msg, encoding="utf-8")
    except Exception:
        pass
    if sys.stderr is not None:
        sys.stderr.write(msg)
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(
                None,
                msg[-1500:] + f"\n\n전체 내용: {log}\nsetup.bat 을 다시 실행해 보세요.",
                "내전 분석 랩 실행 오류", 0x10)
        except Exception:
            pass
    sys.exit(1)
