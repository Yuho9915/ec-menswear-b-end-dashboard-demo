# -*- coding: utf-8 -*-
"""
电商男装可视化看板 DEMO - Flask 后台服务
"""

from flask import Flask, jsonify, request, send_file
from flask_cors import CORS
import json
import os
import datetime
import random

app = Flask(__name__)
CORS(app)

# ─── 简易用户数据库 ───────────────────────────────────────────────────────────
USERS = {
    "admin":    {"password": "admin123",  "role": "管理员",   "role_key": "admin"},
    "manager":  {"password": "manager123", "role": "运营主管",  "role_key": "manager"},
    "operator": {"password": "op123",      "role": "普通运营",  "role_key": "operator"},
    "wh_mgr":   {"password": "wh123",      "role": "仓储主管",  "role_key": "wh_manager"},
    "wh_staff": {"password": "staff123",   "role": "仓储人员",  "role_key": "wh_staff"},
    "analyst":  {"password": "data123",    "role": "数据专员",  "role_key": "analyst"},
}

# 操作日志（内存存储，生产环境应持久化）
OPERATION_LOGS = []

def log_operation(user, role, action, result="成功"):
    OPERATION_LOGS.append({
        "id": len(OPERATION_LOGS) + 1,
        "user": user,
        "role": role,
        "time": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "action": action,
        "result": result
    })

def get_user_from_token(req):
    token = req.headers.get("X-Token", "")
    # token 格式: username:password (base64简化)
    if ":" in token:
        parts = token.split(":", 1)
        uname = parts[0]
        if uname in USERS:
            return uname, USERS[uname]
    return None, None

# ─── 模拟数据生成 ─────────────────────────────────────────────────────────────
def gen_dates(days=180):
    today = datetime.date.today()
    return [(today - datetime.timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days - 1, -1, -1)]

DATE_LIST = gen_dates(180)

def seasonal_factor(date_str):
    month = int(date_str[5:7])
    factors = {1:0.7,2:0.65,3:0.85,4:0.9,5:1.0,6:1.2,7:1.35,8:1.3,9:1.0,10:1.1,11:1.25,12:1.15}
    return factors.get(month, 1.0)

def gen_sales_data():
    data = []
    for d in DATE_LIST:
        f = seasonal_factor(d)
        sales = int(random.gauss(85000 * f, 12000))
        orders = int(random.gauss(420 * f, 60))
        refund_rate = round(random.uniform(0.03, 0.08), 4)
        data.append({
            "date": d,
            "sales": max(sales, 10000),
            "orders": max(orders, 50),
            "refund_rate": refund_rate,
            "avg_price": round(random.uniform(180, 320), 2),
            "conversion": round(random.uniform(0.025, 0.06), 4),
            "avg_delivery_hours": round(random.uniform(18, 36), 1),
            "target_sales": int(90000 * f)
        })
    return data

SALES_DATA = gen_sales_data()

PRODUCTS = [
    {"id":1, "name":"经典白色T恤",     "category":"T恤",  "price":89,  "cost":32, "stock":1200, "sold":3850, "days_no_sale":2},
    {"id":2, "name":"商务修身衬衫",     "category":"衬衫", "price":168, "cost":58, "stock":680,  "sold":2960, "days_no_sale":1},
    {"id":3, "name":"休闲直筒裤",       "category":"裤子", "price":199, "cost":72, "stock":450,  "sold":2340, "days_no_sale":3},
    {"id":4, "name":"夏季POLO衫",       "category":"T恤",  "price":129, "cost":45, "stock":890,  "sold":2180, "days_no_sale":1},
    {"id":5, "name":"修身西裤",         "category":"裤子", "price":268, "cost":98, "stock":320,  "sold":1860, "days_no_sale":2},
    {"id":6, "name":"条纹短袖衬衫",     "category":"衬衫", "price":148, "cost":52, "stock":560,  "sold":1720, "days_no_sale":4},
    {"id":7, "name":"运动休闲裤",       "category":"裤子", "price":159, "cost":55, "stock":740,  "sold":1650, "days_no_sale":1},
    {"id":8,  "name":"男士针织毛衣",     "category":"毛衣", "price":238, "cost":88, "stock":280,  "sold":1420, "days_no_sale":5},
    {"id":9,  "name":"牛仔直筒裤",       "category":"裤子", "price":189, "cost":65, "stock":920,  "sold":1380, "days_no_sale":2},
    {"id":10, "name":"纯色圆领卫衣",     "category":"卫衣", "price":179, "cost":62, "stock":640,  "sold":1250, "days_no_sale":3},
    {"id":11, "name":"复古格纹衬衫",     "category":"衬衫", "price":188, "cost":68, "stock":85,   "sold":120,  "days_no_sale":35},
    {"id":12, "name":"亚麻休闲裤",       "category":"裤子", "price":228, "cost":82, "stock":62,   "sold":95,   "days_no_sale":42},
    {"id":13, "name":"冰丝速干T恤",      "category":"T恤",  "price":99,  "cost":35, "stock":1800, "sold":4200, "days_no_sale":1},
    {"id":14, "name":"商务长袖衬衫",     "category":"衬衫", "price":198, "cost":72, "stock":420,  "sold":1580, "days_no_sale":2},
    {"id":15, "name":"户外冲锋裤",       "category":"裤子", "price":358, "cost":135,"stock":180,  "sold":680,  "days_no_sale":8},
]

WAREHOUSE_DATA = []
for d in DATE_LIST:
    f = seasonal_factor(d)
    WAREHOUSE_DATA.append({
        "date": d,
        "inbound": int(random.gauss(800 * f, 120)),
        "outbound": int(random.gauss(750 * f, 100)),
        "return_inbound": int(random.gauss(60, 15)),
        "transfer": int(random.gauss(30, 10)),
    })

USER_DATA = []
for d in DATE_LIST:
    f = seasonal_factor(d)
    USER_DATA.append({
        "date": d,
        "new_users": int(random.gauss(320 * f, 50)),
        "total_users": 0,
        "activation_rate": round(random.uniform(0.35, 0.55), 4),
        "repurchase_rate": round(random.uniform(0.15, 0.28), 4),
        "retention_d1": round(random.uniform(0.30, 0.45), 4),
        "retention_d7": round(random.uniform(0.15, 0.28), 4),
        "retention_d30": round(random.uniform(0.08, 0.18), 4),
    })
cumulative = 12000
for row in USER_DATA:
    cumulative += row["new_users"]
    row["total_users"] = cumulative

# ─── 工具函数 ──────────────────────────────────────────────────────────────────
def filter_by_date(data, start, end):
    return [r for r in data if start <= r["date"] <= end]

def parse_date_range(req):
    today = datetime.date.today().strftime("%Y-%m-%d")
    start = req.args.get("start", (datetime.date.today() - datetime.timedelta(days=6)).strftime("%Y-%m-%d"))
    end = req.args.get("end", today)
    return start, end

# ─── 认证中间件 ───────────────────────────────────────────────────────────────
def require_auth(f):
    from functools import wraps
    @wraps(f)
    def decorated(*args, **kwargs):
        uname, uinfo = get_user_from_token(request)
        if not uname:
            return jsonify({"code": 401, "msg": "未授权，请先登录", "data": None}), 401
        return f(*args, **kwargs)
    return decorated

# ─── API 路由 ─────────────────────────────────────────────────────────────────

@app.route("/api/login", methods=["POST"])
def login():
    body = request.get_json(force=True)
    uname = body.get("username", "")
    pwd = body.get("password", "")
    if uname in USERS and USERS[uname]["password"] == pwd:
        uinfo = USERS[uname]
        token = f"{uname}:{pwd}"
        log_operation(uname, uinfo["role"], "用户登录")
        return jsonify({"code": 200, "msg": "登录成功", "data": {
            "token": token, "username": uname,
            "role": uinfo["role"], "role_key": uinfo["role_key"]
        }})
    return jsonify({"code": 401, "msg": "用户名或密码错误", "data": None}), 401

@app.route("/api/dashboard/overview", methods=["GET"])
@require_auth
def dashboard_overview():
    uname, uinfo = get_user_from_token(request)
    start, end = parse_date_range(request)
    rows = filter_by_date(SALES_DATA, start, end)
    if not rows:
        return jsonify({"code": 200, "msg": "ok", "data": {}})
    total_sales = sum(r["sales"] for r in rows)
    total_orders = sum(r["orders"] for r in rows)
    avg_refund = round(sum(r["refund_rate"] for r in rows) / len(rows), 4)
    avg_price = round(sum(r["avg_price"] for r in rows) / len(rows), 2)
    avg_conv = round(sum(r["conversion"] for r in rows) / len(rows), 4)
    avg_delivery = round(sum(r["avg_delivery_hours"] for r in rows) / len(rows), 1)
    today_row = rows[-1] if rows else {}
    role_key = uinfo["role_key"]
    sensitive_visible = role_key in ("admin", "manager", "analyst")
    data = {
        "today_sales": today_row.get("sales", 0),
        "total_sales": total_sales if sensitive_visible else "***",
        "today_orders": today_row.get("orders", 0),
        "total_orders": total_orders,
        "avg_price": avg_price if sensitive_visible else "***",
        "conversion": avg_conv,
        "refund_rate": avg_refund,
        "gmv": int(total_sales * 1.12) if sensitive_visible else "***",
        "avg_delivery_hours": avg_delivery,
        "refund_amount": int(total_sales * avg_refund) if sensitive_visible else "***",
        "valid_orders": int(total_orders * (1 - avg_refund)),
        "sensitive_visible": sensitive_visible,
    }
    log_operation(uname, uinfo["role"], f"查看核心数据看板 {start}~{end}")
    return jsonify({"code": 200, "msg": "ok", "data": data})

@app.route("/api/dashboard/trend", methods=["GET"])
@require_auth
def dashboard_trend():
    uname, uinfo = get_user_from_token(request)
    start, end = parse_date_range(request)
    rows = filter_by_date(SALES_DATA, start, end)
    result = [{"date": r["date"], "sales": r["sales"], "target": r["target_sales"], "orders": r["orders"]} for r in rows]
    return jsonify({"code": 200, "msg": "ok", "data": result})

@app.route("/api/dashboard/order_dist", methods=["GET"])
@require_auth
def order_distribution():
    return jsonify({"code": 200, "msg": "ok", "data": {
        "payment": [{"name":"支付宝","value":38},{"name":"微信支付","value":45},{"name":"银行卡","value":12},{"name":"其他","value":5}],
        "source":  [{"name":"APP","value":52},{"name":"小程序","value":31},{"name":"网页","value":17}],
        "status":  [{"name":"已完成","value":68},{"name":"待发货","value":14},{"name":"已退款","value":9},{"name":"待付款","value":9}],
    }})

@app.route("/api/dashboard/compare", methods=["GET"])
@require_auth
def dashboard_compare():
    start, end = parse_date_range(request)
    rows = filter_by_date(SALES_DATA, start, end)
    prev_rows = SALES_DATA[:len(rows)] if len(SALES_DATA) > len(rows) else SALES_DATA
    def agg(rs):
        if not rs: return {"sales":0,"orders":0,"refund_rate":0}
        return {"sales":sum(r["sales"] for r in rs),"orders":sum(r["orders"] for r in rs),"refund_rate":round(sum(r["refund_rate"] for r in rs)/len(rs),4)}
    return jsonify({"code":200,"msg":"ok","data":{"current":agg(rows),"previous":agg(prev_rows)}})

@app.route("/api/products/rank", methods=["GET"])
@require_auth
def product_rank():
    uname, uinfo = get_user_from_token(request)
    sensitive = uinfo["role_key"] in ("admin", "manager", "analyst")
    sorted_p = sorted(PRODUCTS, key=lambda x: x["sold"], reverse=True)
    result = []
    for p in sorted_p:
        item = {"id":p["id"],"name":p["name"],"category":p["category"],"price":p["price"],"sold":p["sold"],"stock":p["stock"]}
        if sensitive:
            item["cost"] = p["cost"]
            item["profit"] = p["price"] - p["cost"]
            item["profit_rate"] = round((p["price"]-p["cost"])/p["price"],4)
        else:
            item["cost"] = "***"
            item["profit"] = "***"
            item["profit_rate"] = "***"
        result.append(item)
    return jsonify({"code":200,"msg":"ok","data":result})

@app.route("/api/products/category", methods=["GET"])
@require_auth
def product_category():
    cats = {}
    for p in PRODUCTS:
        c = p["category"]
        if c not in cats:
            cats[c] = {"category":c,"sales":0,"sold":0,"stock":0,"cost":0}
        cats[c]["sales"] += p["price"] * p["sold"]
        cats[c]["sold"] += p["sold"]
        cats[c]["stock"] += p["stock"]
        cats[c]["cost"] += p["cost"] * p["sold"]
    result = []
    total_sales = sum(v["sales"] for v in cats.values())
    for v in cats.values():
        v["ratio"] = round(v["sales"] / total_sales, 4) if total_sales else 0
        v["profit"] = v["sales"] - v["cost"]
        v["profit_rate"] = round(v["profit"] / v["sales"], 4) if v["sales"] else 0
        result.append(v)
    return jsonify({"code":200,"msg":"ok","data":result})

@app.route("/api/products/warning", methods=["GET"])
@require_auth
def product_warning():
    warnings = []
    for p in PRODUCTS:
        if p["stock"] < 100:
            warnings.append({"id":p["id"],"name":p["name"],"category":p["category"],"stock":p["stock"],"level":"red","type":"缺货预警","msg":f"库存仅剩{p['stock']}件，建议紧急补货"})
        elif p["stock"] > p["sold"] * 0.5 and p["stock"] > 800:
            warnings.append({"id":p["id"],"name":p["name"],"category":p["category"],"stock":p["stock"],"level":"yellow","type":"积压预警","msg":f"库存{p['stock']}件，超过近期销量50%，注意清库"})
        if p["days_no_sale"] > 30:
            warnings.append({"id":p["id"],"name":p["name"],"category":p["category"],"stock":p["stock"],"level":"red","type":"滞销预警","msg":f"已{p['days_no_sale']}天未售出，建议促销处理"})
    return jsonify({"code":200,"msg":"ok","data":warnings})

@app.route("/api/warehouse/trend", methods=["GET"])
@require_auth
def warehouse_trend():
    start, end = parse_date_range(request)
    rows = filter_by_date(WAREHOUSE_DATA, start, end)
    return jsonify({"code":200,"msg":"ok","data":rows})

@app.route("/api/warehouse/overview", methods=["GET"])
@require_auth
def warehouse_overview():
    uname, uinfo = get_user_from_token(request)
    sensitive = uinfo["role_key"] in ("admin", "wh_manager")
    total_stock = sum(p["stock"] for p in PRODUCTS)
    total_cost = sum(p["cost"] * p["stock"] for p in PRODUCTS)
    avg_turnover = round(sum(p["sold"] / max(p["stock"],1) for p in PRODUCTS) / len(PRODUCTS), 2)
    stale_stock = sum(p["stock"] for p in PRODUCTS if p["days_no_sale"] > 30)
    return jsonify({"code":200,"msg":"ok","data":{
        "total_stock": total_stock,
        "total_cost": total_cost if sensitive else "***",
        "avg_turnover_rate": avg_turnover,
        "turnover_days": round(365/avg_turnover,1) if avg_turnover else 0,
        "stale_ratio": round(stale_stock/total_stock,4) if total_stock else 0,
        "health": "良好" if avg_turnover > 3 else "偏低",
        "loss_rate": round(random.uniform(0.005, 0.02), 4),
    }})

@app.route("/api/users/trend", methods=["GET"])
@require_auth
def users_trend():
    start, end = parse_date_range(request)
    rows = filter_by_date(USER_DATA, start, end)
    result = [{"date":r["date"],"new_users":r["new_users"],"total_users":r["total_users"],"activation_rate":r["activation_rate"]} for r in rows]
    return jsonify({"code":200,"msg":"ok","data":result})

@app.route("/api/users/profile", methods=["GET"])
@require_auth
def users_profile():
    return jsonify({"code":200,"msg":"ok","data":{
        "gender":   [{"name":"男","value":82},{"name":"女","value":18}],
        "age":      [{"name":"18-24","value":22},{"name":"25-34","value":38},{"name":"35-44","value":25},{"name":"45+","value":15}],
        "region":   [{"name":"广东","value":18},{"name":"江苏","value":12},{"name":"浙江","value":11},{"name":"北京","value":9},{"name":"上海","value":8},{"name":"其他","value":42}],
        "consume":  [{"name":"高消费(>500)","value":15},{"name":"中消费(200-500)","value":45},{"name":"低消费(<200)","value":40}],
    }})

@app.route("/api/users/retention", methods=["GET"])
@require_auth
def users_retention():
    start, end = parse_date_range(request)
    rows = filter_by_date(USER_DATA, start, end)
    result = [{"date":r["date"],"d1":r["retention_d1"],"d7":r["retention_d7"],"d30":r["retention_d30"]} for r in rows]
    return jsonify({"code":200,"msg":"ok","data":result})

@app.route("/api/users/funnel", methods=["GET"])
@require_auth
def users_funnel():
    return jsonify({"code":200,"msg":"ok","data":[
        {"stage":"浏览",  "count":100000},
        {"stage":"加购",  "count":38000},
        {"stage":"下单",  "count":18000},
        {"stage":"支付",  "count":15200},
        {"stage":"复购",  "count":3648},
    ],"repurchase":{
        "rate": 0.24,
        "orders": 3648,
        "avg_interval": 18,
        "by_level": [
            {"level":"高消费","count":1520},
            {"level":"中消费","count":1480},
            {"level":"低消费","count":648}
        ],
        "by_category": [
            {"name":"T恤","count":1120},
            {"name":"衬衫","count":890},
            {"name":"裤子","count":780},
            {"name":"卫衣","count":520},
            {"name":"毛衣","count":338}
        ],
        "trend": [
            {"date":"2026-01","rate":0.20},
            {"date":"2026-02","rate":0.21},
            {"date":"2026-03","rate":0.24}
        ]
    }})

@app.route("/api/products/refund", methods=["GET"])
@require_auth
def products_refund():
    uname, uinfo = get_user_from_token(request)
    sensitive = uinfo["role_key"] in ("admin", "manager")
    return jsonify({"code":200,"msg":"ok","data":{
        "kpi": {
            "total": 1284,
            "rate": 0.082,
            "amount": 128640 if sensitive else "***",
            "avg_duration": 2.3,
            "alert_count": 3
        },
        "trend": [
            {"date":"2026-01","count":380,"amount":38000},
            {"date":"2026-02","count":420,"amount":42000},
            {"date":"2026-03","count":484,"amount":48640}
        ],
        "reasons": [
            {"reason":"质量问题",  "count":385, "pct":0.30},
            {"reason":"尺寸不符",  "count":321, "pct":0.25},
            {"reason":"七天无理由","count":449, "pct":0.35},
            {"reason":"物流破损",  "count":129, "pct":0.10}
        ],
        "rank": [
            {"name":"修身休闲裤",  "category":"裤子","refund":98,  "rate":0.19,"amount":9800  if sensitive else "***"},
            {"name":"纯棉圆领T恤", "category":"T恤","refund":85,  "rate":0.07,"amount":8500  if sensitive else "***"},
            {"name":"商务衬衫",    "category":"衬衫","refund":76,  "rate":0.12,"amount":11400 if sensitive else "***"},
            {"name":"连帽卫衣",    "category":"卫衣","refund":64,  "rate":0.09,"amount":9600  if sensitive else "***"},
            {"name":"羊毛混纺毛衣","category":"毛衣","refund":58,  "rate":0.16,"amount":14500 if sensitive else "***"}
        ],
        "alerts": [
            {"name":"修身休闲裤","category":"裤子","rate":0.19,"level":"red", "duration":"已持续3天","suggestion":"建议核查尺码标准，更新商品详情页尺码表"},
            {"name":"羊毛混纺毛衣","category":"毛衣","rate":0.16,"level":"red", "duration":"已持续2天","suggestion":"建议联系供应商检查批次质量问题"},
            {"name":"商务衬衫","category":"衬衫","rate":0.12,"level":"yellow","duration":"已持续1天","suggestion":"关注退款原因，重点跟进物流破损问题"}
        ],
        "orders": [
            {"id":"1001****2341","name":"修身休闲裤",  "category":"裤子","amount":198 if sensitive else "***","reason":"尺寸不符",  "status":"已完成","time":"2026-03-15","owner":"商品运营"},
            {"id":"1002****8821","name":"纯棉圆领T恤", "category":"T恤","amount":89  if sensitive else "***","reason":"质量问题",  "status":"处理中","time":"2026-03-16","owner":"采购"},
            {"id":"1003****4412","name":"商务衬衫",    "category":"衬衫","amount":299 if sensitive else "***","reason":"七天无理由","status":"已完成","time":"2026-03-16","owner":"运营"},
            {"id":"1004****7731","name":"连帽卫衣",    "category":"卫衣","amount":229 if sensitive else "***","reason":"物流破损",  "status":"待审核","time":"2026-03-17","owner":"仓储"},
            {"id":"1005****3309","name":"羊毛混纺毛衣","category":"毛衣","amount":459 if sensitive else "***","reason":"质量问题",  "status":"已拒绝","time":"2026-03-17","owner":"商品运营"}
        ]
    }})

@app.route("/api/logs", methods=["GET"])
@require_auth
def get_logs():
    uname, uinfo = get_user_from_token(request)
    if uinfo["role_key"] == "admin":
        logs = OPERATION_LOGS
    else:
        logs = [l for l in OPERATION_LOGS if l["user"] == uname]
    page = int(request.args.get("page", 1))
    per_page = 10
    total = len(logs)
    start_idx = (page - 1) * per_page
    paged = logs[start_idx:start_idx + per_page]
    return jsonify({"code":200,"msg":"ok","data":{"total":total,"page":page,"list":list(reversed(paged))}})

@app.route("/api/export", methods=["GET"])
@require_auth
def export_data():
    uname, uinfo = get_user_from_token(request)
    board = request.args.get("board", "overview")
    fmt = request.args.get("format", "json")
    start, end = parse_date_range(request)
    rows = filter_by_date(SALES_DATA, start, end)
    export_data = [{"date":r["date"],"sales":r["sales"],"orders":r["orders"],"refund_rate":r["refund_rate"]} for r in rows]
    log_operation(uname, uinfo["role"], f"导出数据 board={board} format={fmt} {start}~{end}")
    return jsonify({"code":200,"msg":"导出成功（DEMO模式返回JSON）","data":export_data[:20]})

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"code":200,"msg":"服务运行正常","data":{"time":datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")}})

@app.route("/", methods=["GET"])
def index():
    # 尝试从项目根目录提供 index.html
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    index_path = os.path.join(root, "index.html")
    if os.path.exists(index_path):
        return send_file(index_path)
    return jsonify({"code":200,"msg":"后台服务运行正常，请用浏览器直接打开 index.html 访问看板","data":None})

@app.route("/favicon.ico", methods=["GET"])
def favicon():
    return "", 204

# 静态文件支持：允许 Flask 服务前端文件（当通过 http://127.0.0.1:5000 访问时）
@app.route("/frontend/<path:filename>", methods=["GET"])
def frontend_files(filename):
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")
    full_path = os.path.realpath(os.path.join(root, filename))
    real_root = os.path.realpath(root)
    if not full_path.startswith(real_root):
        return jsonify({"code": 403, "msg": "禁止访问"}), 403
    return send_file(full_path)

@app.route("/pages/<path:filename>", methods=["GET"])
def pages_files(filename):
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "pages")
    full_path = os.path.realpath(os.path.join(root, filename))
    real_root = os.path.realpath(root)
    if not full_path.startswith(real_root):
        return jsonify({"code": 403, "msg": "禁止访问"}), 403
    return send_file(full_path)

if __name__ == "__main__":
    print("="*50)
    print("电商男装可视化看板 DEMO 后台服务")
    print("服务地址: http://127.0.0.1:5000")
    print("="*50)
    app.run(host="127.0.0.1", port=5000, debug=False)
