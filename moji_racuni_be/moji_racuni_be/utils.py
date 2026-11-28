import logging
from django.db import connection

logger = logging.getLogger(__name__)


# ==========================================================
#                  CUSTOM DATABASE QUERIES
# ==========================================================

def dictfetchall(cursor):
    columns = [col[0] for col in cursor.description]
    return [
        dict(zip(columns, row))
        for row in cursor.fetchall()
    ]


def _sanitize_order_column(order_by, allowed_columns, default_key):
    if order_by in allowed_columns:
        return allowed_columns[order_by]

    logger.warning(
        "Unsupported orderBy value '%s'. Falling back to '%s'. Allowed values: %s",
        order_by,
        default_key,
        ", ".join(allowed_columns.keys()),
    )
    return allowed_columns[default_key]


def _sanitize_order_direction(ascending_order):
    if ascending_order is None:
        return "ASC"
    normalized = str(ascending_order).strip().lower()
    if normalized in ["asc", "true", "1"]:
        return "ASC"
    if normalized in ["desc", "false", "0"]:
        return "DESC"

    logger.warning(
        "Unsupported ascendingOrder value '%s'. Falling back to 'ASC'.",
        ascending_order,
    )
    return "ASC"
    
def fill_empty_hours(hours_list, type):
    new_hours_list = hours_list
    for i in range(24):
        found = False
        for hour in hours_list:
            if i == hour["hourNum"]:
                found = True
                break
        if not found:
            if type == "count":
                new_hour_info = {"hourNum": i, "count": 0}
            elif type == "spent":
                new_hour_info = {"hourNum": i, "spent": 0}
            new_hours_list.append(new_hour_info)
    sorted_list = sorted(new_hours_list, key=lambda d: d['hourNum'])
    sorted_list.append(sorted_list.pop(0))
    return sorted_list

def fill_empty_weekdays(weekdays_list, type):
    new_weekdays_list = weekdays_list
    for i in range(1, 8):
        found = False
        for weekday in weekdays_list:
            if i == weekday["dayofweek"]:
                found = True
                break
        if not found:
            if type == "count":
                new_weekday_info = {"dayofweek": i, "count": 0}
            elif type == "spent":
                new_weekday_info = {"dayofweek": i, "spent": 0}
            new_weekdays_list.append(new_weekday_info)
    sorted_list = sorted(new_weekdays_list, key=lambda d: d['dayofweek'])
    return sorted_list
    
def fill_empty_months(months_list, type):
    new_months_list = months_list
    for i in range(1, 13):
        found = False
        for month in months_list:
            if i == month["monthNum"]:
                found = True
                break
        if not found:
            if type == "count":
                new_month_info = {"monthNum": i, "count": 0}
            elif type == "spent":
                new_month_info = {"monthNum": i, "spent": 0}
            new_months_list.append(new_month_info)
    sorted_list = sorted(new_months_list, key=lambda d: d['monthNum'])
    return sorted_list
    
def get_distinct_receipts():
    with connection.cursor() as cursor:
        cursor.execute(
            '''
            SELECT rr.*
                FROM receipt_receipt rr
                JOIN (
                    SELECT MIN(id) AS id
                        FROM receipt_receipt
                        GROUP BY link
                ) dedup ON dedup.id = rr.id
            '''
        )
        receipts = dictfetchall(cursor)
    return receipts
    
def get_last_receipt(user):
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM receipt_receipt WHERE user = %s ORDER BY date DESC LIMIT 1", [user.id])
        row = cursor.fetchone()
        
    if (row == None):
        return row
    
    receipt = {
        "id": row[0],
        "date": row[1], 
        "link": row[2], 
        "companyUnit": row[3],
        "user": row[4], 
        "totalPrice": row[5], 
        "totalVat": row[6]
    }
    return receipt

def get_last_report():
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM receipt_report WHERE date = (SELECT MAX(date) FROM receipt_report)")
        row = cursor.fetchone()
        
    if (row == None):
        return row
    
    receipt = {
        "id": row[0],
        "date": row[1], 
        "request": row[2], 
        "response": row[3],
        "closed": row[4], 
        "seen": row[5], 
        "receipt": row[6],
        "user": row[7]
    }
    return receipt

def get_total_spent(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT SUM(totalPrice), SUM(totalVat), count(*), max(totalPrice), avg(totalPrice) 
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r
                    WHERE r.date BETWEEN %s AND %s
                ''', 
                [dateFrom, dateTo])
            row = cursor.fetchone()
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT SUM(totalPrice), SUM(totalVat), count(*), max(totalPrice), avg(totalPrice) 
                    FROM receipt_receipt
                    WHERE user = %s AND date BETWEEN %s AND %s
                ''', 
                [user.id, dateFrom, dateTo])
            row = cursor.fetchone()
            
    total_spent_info = {
        "totalSpent": row[0],
        "totalSpentVat": row[1],
        "receiptsCount": row[2],
        "mostSpentReceipt": row[3],
        "avgSpentReceipt": row[4],
    }
    return total_spent_info

def get_receipts_sum_by_hours(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT HOUR(date) hourNum, count(*) count
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r
                    WHERE r.date BETWEEN %s AND %s
                    GROUP BY HOUR(r.date)
                ''',
                [dateFrom, dateTo])
            receipts_by_hours = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT HOUR(date) hourNum, count(*) count
                    FROM receipt_receipt
                    WHERE user = %s AND date BETWEEN %s AND %s
                    GROUP BY HOUR(date)
                ''',
                [user.id, dateFrom, dateTo])
            receipts_by_hours = dictfetchall(cursor)
    receipts_by_hours = fill_empty_hours(receipts_by_hours, "count")
    return receipts_by_hours

def get_receipts_sum_by_weekdays(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT (DAYOFWEEK(date)+5)%%7+1 dayofweek, count(*) count 
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r 
                    WHERE r.date BETWEEN %s AND %s 
                    GROUP BY (DAYOFWEEK(r.date)+5)%%7+1
                ''',
                [dateFrom, dateTo])
            receipts_by_weekdays = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT (DAYOFWEEK(date)+5)%%7+1 dayofweek, count(*) count 
                    FROM receipt_receipt 
                    WHERE user = %s AND date BETWEEN %s AND %s 
                    GROUP BY (DAYOFWEEK(date)+5)%%7+1
                ''',
                [user.id, dateFrom, dateTo])
            receipts_by_weekdays = dictfetchall(cursor)
    receipts_by_weekdays = fill_empty_weekdays(receipts_by_weekdays, "count")
    return receipts_by_weekdays

def get_receipts_sum_by_months(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MONTH(date) monthNum, count(*) count 
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r 
                    WHERE r.date BETWEEN %s AND %s 
                    GROUP BY MONTH(r.date)
                ''',
                [dateFrom, dateTo])
            receipts_by_months = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MONTH(date) monthNum, count(*) count 
                    FROM receipt_receipt 
                    WHERE user = %s AND date BETWEEN %s AND %s 
                    GROUP BY MONTH(date)
                ''',
                [user.id, dateFrom, dateTo])
            receipts_by_months = dictfetchall(cursor)
    receipts_by_months = fill_empty_months(receipts_by_months, "count")
    return receipts_by_months

def get_money_spent_by_hours(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT HOUR(date) hourNum, sum(r.totalPrice) spent
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r
                    WHERE r.date BETWEEN %s AND %s
                    GROUP BY HOUR(r.date)
                ''',
                [dateFrom, dateTo])
            spent_by_hours = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT HOUR(date) hourNum, sum(totalPrice) spent
                    FROM receipt_receipt
                    WHERE user = %s AND date BETWEEN %s AND %s
                    GROUP BY HOUR(date)
                ''',
                [user.id, dateFrom, dateTo])
            spent_by_hours = dictfetchall(cursor)
    spent_by_hours = fill_empty_hours(spent_by_hours, "spent")
    return spent_by_hours

def get_money_spent_by_weekdays(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT (DAYOFWEEK(date)+5)%%7+1 dayofweek, sum(r.totalPrice) spent 
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r 
                    WHERE r.date BETWEEN %s AND %s 
                    GROUP BY (DAYOFWEEK(r.date)+5)%%7+1
                ''',
                [dateFrom, dateTo])
            receipts_by_weekdays = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT (DAYOFWEEK(date)+5)%%7+1 dayofweek, sum(totalPrice) spent 
                    FROM receipt_receipt 
                    WHERE user = %s AND date BETWEEN %s AND %s 
                    GROUP BY (DAYOFWEEK(date)+5)%%7+1
                ''',
                [user.id, dateFrom, dateTo])
            receipts_by_weekdays = dictfetchall(cursor)
    receipts_by_weekdays = fill_empty_weekdays(receipts_by_weekdays, "spent")
    return receipts_by_weekdays

def get_money_spent_by_months(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MONTH(date) monthNum, sum(r.totalPrice) spent 
                    FROM (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r 
                    WHERE r.date BETWEEN %s AND %s 
                    GROUP BY MONTH(r.date)
                ''',
                [dateFrom, dateTo])
            receipts_by_months = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MONTH(date) monthNum, sum(totalPrice) spent 
                    FROM receipt_receipt 
                    WHERE user = %s AND date BETWEEN %s AND %s 
                    GROUP BY MONTH(date)
                ''',
                [user.id, dateFrom, dateTo])
            receipts_by_months = dictfetchall(cursor)
    receipts_by_months = fill_empty_months(receipts_by_months, "spent")
    return receipts_by_months

def get_most_spent_in_a_day(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MAX(innerQuery.sumPrice) FROM (
                    SELECT DATE(r.date) foundDate, SUM(r.totalPrice) sumPrice
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        WHERE r.date BETWEEN %s AND %s
                        GROUP BY DATE(r.date)
                ) innerQuery
                ''', 
                [dateFrom, dateTo])
            row = cursor.fetchone()
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MAX(innerQuery.sumPrice) FROM (
                    SELECT DATE(r.date) foundDate, SUM(r.totalPrice) sumPrice
                        FROM receipt_receipt r
                        WHERE r.user = %s AND r.date BETWEEN %s AND %s
                        GROUP BY DATE(r.date)
                ) innerQuery
                ''', 
                [user.id, dateFrom, dateTo])
            row = cursor.fetchone()
            
    most_spent_in_a_day = {
        "mostSpent": row[0],
    }
    return most_spent_in_a_day

def get_most_valuable_items(user, dateFrom, dateTo, limit):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT i.* FROM receipt_item i
                    JOIN (
                        SELECT rr.*
                            FROM receipt_receipt rr
                            JOIN (
                                SELECT MIN(id) AS id
                                    FROM receipt_receipt
                                    GROUP BY link
                            ) dedup ON dedup.id = rr.id
                    ) r ON i.receipt = r.id
                    WHERE r.date BETWEEN %s AND %s
                    AND i.id = (
                        SELECT i2.id FROM receipt_item i2
                            JOIN (
                                SELECT rr2.*
                                    FROM receipt_receipt rr2
                                    JOIN (
                                        SELECT MIN(id) AS id
                                            FROM receipt_receipt
                                            GROUP BY link
                                    ) dedup2 ON dedup2.id = rr2.id
                            ) r2 ON i2.receipt = r2.id
                            WHERE i2.name = i.name AND r2.date BETWEEN %s AND %s
                            ORDER BY i2.price DESC, i2.id DESC
                            LIMIT 1
                    )
                    ORDER BY i.price DESC, i.id DESC
                    LIMIT %s
                ''', 
                [dateFrom, dateTo, dateFrom, dateTo, limit])
            items = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT i.* FROM receipt_item i
                    JOIN receipt_receipt r ON i.receipt = r.id
                    WHERE r.user = %s AND r.date BETWEEN %s AND %s
                    AND i.id = (
                        SELECT i2.id FROM receipt_item i2
                            JOIN receipt_receipt r2 ON i2.receipt = r2.id
                            WHERE r2.user = %s AND r2.date BETWEEN %s AND %s AND i2.name = i.name
                            ORDER BY i2.price DESC, i2.id DESC
                            LIMIT 1
                    )
                    ORDER BY i.price DESC, i.id DESC
                    LIMIT %s
                ''', 
                [user.id, dateFrom, dateTo, user.id, dateFrom, dateTo, limit])
            items = dictfetchall(cursor)
    return items

def get_most_items_on_receipt(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MAX(innerQuery.itemsCount), AVG(innerQuery.itemsCount) 
                    FROM (
                        SELECT COUNT(*) AS itemsCount 
                            FROM receipt_item i 
                            JOIN receipt_receipt r ON i.receipt = r.id 
                            WHERE r.date BETWEEN %s AND %s
                            GROUP BY i.receipt
                        ) 
                    innerQuery
                ''', 
                [dateFrom, dateTo])
            row = cursor.fetchone()
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT MAX(innerQuery.itemsCount), AVG(innerQuery.itemsCount) 
                    FROM (
                        SELECT COUNT(*) AS itemsCount 
                            FROM receipt_item i 
                            JOIN receipt_receipt r ON i.receipt = r.id 
                            WHERE r.user = %s AND r.date BETWEEN %s AND %s
                            GROUP BY i.receipt
                        ) 
                    innerQuery
                ''', 
                [user.id, dateFrom, dateTo])
            row = cursor.fetchone()
            
    most_items = {
        "mostItems": row[0],
        "avgItems": row[1],
    }
    return most_items

def count_visited_companies(user, dateFrom, dateTo):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT COUNT(DISTINCT c.tin) AS companyCount, COUNT(DISTINCT u.id) AS unitCount
                    FROM company_company c
                    JOIN company_companyunit u ON c.tin = u.company
                    JOIN receipt_receipt r ON u.id = r.companyUnit
                    WHERE r.date BETWEEN %s AND %s
                ''', 
                [dateFrom, dateTo])
            row = cursor.fetchone()
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT COUNT(DISTINCT c.tin) AS companyCount, COUNT(DISTINCT u.id) AS unitCount
                    FROM company_company c
                    JOIN company_companyunit u ON c.tin = u.company
                    JOIN receipt_receipt r ON u.id = r.companyUnit
                    WHERE r.user = %s AND r.date BETWEEN %s AND %s
                ''', 
                [user.id, dateFrom, dateTo])
            row = cursor.fetchone()
            
    visited_info = {
        "companyCount": row[0],
        "unitCount": row[1]
    }
    return visited_info

def get_most_spent_companies(user, dateFrom, dateTo, limit):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.receiptCount AS receiptCount, innerQuery.priceSum, innerQuery.unitCount, innerQuery.companyTin, innerQuery.companyName FROM (
                    SELECT COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum, COUNT(DISTINCT u.id) AS unitCount, c.tin AS companyTin, c.name AS companyName
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        WHERE r.date BETWEEN %s AND %s
                        GROUP BY c.tin
                ) innerQuery 
                    ORDER BY priceSum DESC, receiptCount DESC
                    LIMIT %s
                ''', 
                [dateFrom, dateTo, limit])
            most_spent_companies = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.receiptCount AS receiptCount, innerQuery.priceSum, innerQuery.unitCount, innerQuery.companyTin, innerQuery.companyName FROM (
                    SELECT COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum, COUNT(DISTINCT u.id) AS unitCount, c.tin AS companyTin, c.name AS companyName
                        FROM receipt_receipt r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        WHERE r.user = %s AND r.date BETWEEN %s AND %s
                        GROUP BY c.tin
                ) innerQuery 
                    ORDER BY priceSum DESC, receiptCount DESC
                    LIMIT %s
                ''', 
                [user.id, dateFrom, dateTo, limit])
            most_spent_companies = dictfetchall(cursor)
    return most_spent_companies

def get_most_visited_companies(user, dateFrom, dateTo, limit):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.receiptCount AS receiptCount, innerQuery.priceSum, innerQuery.unitCount, innerQuery.companyTin, innerQuery.companyName FROM (
                    SELECT COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum, COUNT(DISTINCT u.id) AS unitCount, c.tin AS companyTin, c.name AS companyName
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        WHERE r.date BETWEEN %s AND %s
                        GROUP BY c.tin
                ) innerQuery 
                    ORDER BY receiptCount DESC, priceSum DESC
                    LIMIT %s
                ''', 
                [dateFrom, dateTo, limit])
            most_visited_companies = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.receiptCount AS receiptCount, innerQuery.priceSum, innerQuery.unitCount, innerQuery.companyTin, innerQuery.companyName FROM (
                    SELECT COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum, COUNT(DISTINCT u.id) AS unitCount, c.tin AS companyTin, c.name AS companyName
                        FROM receipt_receipt r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        WHERE r.user = %s AND r.date BETWEEN %s AND %s
                        GROUP BY c.tin
                ) innerQuery 
                    ORDER BY receiptCount DESC, priceSum DESC
                    LIMIT %s
                ''', 
                [user.id, dateFrom, dateTo, limit])
            most_visited_companies = dictfetchall(cursor)
    return most_visited_companies

def get_most_spent_types(user, dateFrom, dateTo, limit):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.companyType, innerQuery.receiptCount AS receiptCount, innerQuery.priceSum FROM (
                    SELECT t.name AS companyType, COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum 
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        JOIN company_company_type ct ON c.tin = ct.company_id
                        JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE r.date BETWEEN %s AND %s
                        AND t.user = %s
                        GROUP BY t.id
                ) innerQuery 
                    ORDER BY priceSum DESC, receiptCount DESC
                    LIMIT %s;
                ''', 
                [dateFrom, dateTo, user.id, limit])
            most_spent_types = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.companyType, innerQuery.receiptCount AS receiptCount, innerQuery.priceSum FROM (
                    SELECT t.name AS companyType, COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum 
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        WHERE user = %s
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        JOIN company_company_type ct ON c.tin = ct.company_id
                        JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE r.date BETWEEN %s AND %s
                        AND t.user = %s
                        GROUP BY t.id
                ) innerQuery 
                    ORDER BY priceSum DESC, receiptCount DESC
                    LIMIT %s;
                ''', 
                [user.id, dateFrom, dateTo, user.id, limit])
            most_spent_types = dictfetchall(cursor)
    return most_spent_types

def get_most_visited_types(user, dateFrom, dateTo, limit):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.companyType, innerQuery.receiptCount AS receiptCount, innerQuery.priceSum FROM (
                    SELECT t.name AS companyType, COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum 
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        JOIN company_company_type ct ON c.tin = ct.company_id
                        JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE r.date BETWEEN %s AND %s
                        AND t.user = %s
                        GROUP BY t.id
                ) innerQuery 
                    ORDER BY receiptCount DESC, priceSum DESC
                    LIMIT %s;
                ''', 
                [dateFrom, dateTo, user.id, limit])
            most_visited_types = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT innerQuery.companyType, innerQuery.receiptCount AS receiptCount, innerQuery.priceSum FROM (
                    SELECT t.name AS companyType, COUNT(r.id) AS receiptCount, SUM(r.totalPrice) AS priceSum 
                        FROM (
                            SELECT rr.*
                                FROM receipt_receipt rr
                                JOIN (
                                    SELECT MIN(id) AS id
                                        FROM receipt_receipt
                                        WHERE user = %s
                                        GROUP BY link
                                ) dedup ON dedup.id = rr.id
                        ) r
                        JOIN company_companyunit u ON r.companyUnit = u.id
                        JOIN company_company c ON u.company = c.tin
                        JOIN company_company_type ct ON c.tin = ct.company_id
                        JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE r.date BETWEEN %s AND %s
                        AND t.user = %s
                        GROUP BY t.id
                ) innerQuery 
                    ORDER BY receiptCount DESC, priceSum DESC
                    LIMIT %s;
                ''', 
                [user.id, dateFrom, dateTo, user.id, limit])
            most_visited_types = dictfetchall(cursor)
    return most_visited_types

def get_company_visits(user, tin):
    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT count(*), SUM(r.totalPrice) FROM receipt_receipt r
                    JOIN company_companyunit u ON r.companyUnit = u.id
                    WHERE u.company = %s
                ''', 
                [tin])
            row = cursor.fetchone()
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                '''
                SELECT count(*), SUM(r.totalPrice) FROM receipt_receipt r
                    JOIN company_companyunit u ON r.companyUnit = u.id
                    WHERE r.user = %s AND u.company = %s
                ''', 
                [user.id, tin])
            row = cursor.fetchone()
            
    company_visits = {
        "visits": row[0],
        "spent": row[1]
    }
    return company_visits

def filter_receipts(user, dateFrom, dateTo, id, unitName, tin, priceFrom, priceTo, orderBy, ascendingOrder):
    allowed_order_columns = {
        "id": "r.id",
        "date": "r.date",
        "totalPrice": "r.totalPrice",
        "totalVat": "r.totalVat",
        "unitName": "u.name",
        "tin": "u.company",
    }
    safe_order_column = _sanitize_order_column(orderBy, allowed_order_columns, "date")
    safe_order_direction = _sanitize_order_direction(ascendingOrder)
    id_like = id
    unit_or_company_name_like = f"%{unitName}%"
    tin_like = f"{tin}%"

    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                f'''
                SELECT r.* FROM receipt_receipt r
                    JOIN (
                        SELECT MIN(id) AS id
                            FROM receipt_receipt
                            GROUP BY link
                    ) dedup ON dedup.id = r.id
                    JOIN company_companyunit u ON r.companyUnit = u.id
                    JOIN company_company c ON u.company = c.tin
                    WHERE r.date BETWEEN %s AND %s
                    AND CAST(r.id AS CHAR) LIKE %s
                    AND (
                        LOWER(u.name) LIKE LOWER(%s)
                        OR LOWER(c.name) LIKE LOWER(%s)
                    )
                    AND CAST(u.company AS CHAR) LIKE %s
                    AND r.totalPrice BETWEEN %s AND %s
                    ORDER BY {safe_order_column} {safe_order_direction}
                ''',
                [dateFrom, dateTo, id_like, unit_or_company_name_like, unit_or_company_name_like, tin_like, priceFrom, priceTo]
            )
            filtered_receipts = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                f'''
                SELECT r.* FROM receipt_receipt r
                    JOIN company_companyunit u ON r.companyUnit = u.id
                    JOIN company_company c ON u.company = c.tin
                    WHERE r.date BETWEEN %s AND %s
                    AND CAST(r.id AS CHAR) LIKE %s
                    AND (
                        LOWER(u.name) LIKE LOWER(%s)
                        OR LOWER(c.name) LIKE LOWER(%s)
                    )
                    AND CAST(u.company AS CHAR) LIKE %s
                    AND r.totalPrice BETWEEN %s AND %s
                    AND r.user = %s
                    ORDER BY {safe_order_column} {safe_order_direction}
                ''',
                [dateFrom, dateTo, id_like, unit_or_company_name_like, unit_or_company_name_like, tin_like, priceFrom, priceTo, user.id]
            )
            filtered_receipts = dictfetchall(cursor)
    return filtered_receipts

def filter_reports(user, dateFrom, dateTo, id, receipt, username, request, orderBy, ascendingOrder):
    allowed_order_columns = {
        "id": "r.id",
        "date": "r.date",
        "receipt": "r.receipt",
        "username": "u.username",
        "request": "r.request",
        "seen": "r.seen",
        "closed": "r.closed",
    }
    safe_order_column = _sanitize_order_column(orderBy, allowed_order_columns, "date")
    safe_order_direction = _sanitize_order_direction(ascendingOrder)
    id_like = id
    receipt_like = receipt
    username_like = f"%{username}%"
    request_like = f"%{request}%"

    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            cursor.execute(
                f'''
                SELECT r.* FROM receipt_report r
                    JOIN account_user u ON r.user = u.id
                    WHERE r.date BETWEEN %s AND %s
                    AND CAST(r.id AS CHAR) LIKE %s
                    AND CAST(r.receipt AS CHAR) LIKE %s
                    AND u.username LIKE %s
                    AND r.request LIKE %s
                    ORDER BY {safe_order_column} {safe_order_direction}
                ''',
                [dateFrom, dateTo, id_like, receipt_like, username_like, request_like]
            )
            filtered_reports = dictfetchall(cursor)
    else:
        allowed_order_columns_regular = {
            "id": "r.id",
            "date": "r.date",
            "receipt": "r.receipt",
            "request": "r.request",
            "seen": "r.seen",
            "closed": "r.closed",
        }
        safe_order_column_regular = _sanitize_order_column(orderBy, allowed_order_columns_regular, "date")
        with connection.cursor() as cursor:
            cursor.execute(
                f'''
                SELECT r.* FROM receipt_report r
                    WHERE r.date BETWEEN %s AND %s
                    AND CAST(r.id AS CHAR) LIKE %s
                    AND CAST(r.receipt AS CHAR) LIKE %s
                    AND r.request LIKE %s
                    AND r.user = %s
                    ORDER BY {safe_order_column_regular} {safe_order_direction}
                ''',
                [dateFrom, dateTo, id_like, receipt_like, request_like, user.id]
            )
            filtered_reports = dictfetchall(cursor)
    return filtered_reports

def filter_companies(user, name, tin, type, orderBy, ascendingOrder):
    allowed_order_columns = {
        "tin": "c.tin",
        "name": "c.name",
        "type": "t.name",
    }
    safe_order_column = _sanitize_order_column(orderBy, allowed_order_columns, "name")
    safe_order_direction = _sanitize_order_direction(ascendingOrder)
    name_like = f"%{name}%"
    tin_like = f"%{tin}%"

    if (user.role == "ADMIN"):
        with connection.cursor() as cursor:
            if (type == "%"):
                cursor.execute(
                    f'''
                    SELECT DISTINCT c.* FROM company_company c
                        LEFT JOIN company_company_type ct ON c.tin = ct.company_id
                        LEFT JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE LOWER(c.name) LIKE LOWER(%s)
                        AND CAST(c.tin AS CHAR) LIKE %s
                        ORDER BY {safe_order_column} {safe_order_direction}
                    ''',
                    [name_like, tin_like]
                )
            else:
                cursor.execute(
                    f'''
                    SELECT DISTINCT c.* FROM company_company c
                        LEFT JOIN company_company_type ct ON c.tin = ct.company_id
                        LEFT JOIN company_companytype t ON ct.companytype_id = t.id
                        WHERE LOWER(c.name) LIKE LOWER(%s)
                        AND CAST(c.tin AS CHAR) LIKE %s
                        AND LOWER(t.name) LIKE LOWER(%s)
                        ORDER BY {safe_order_column} {safe_order_direction}
                    ''',
                    [name_like, tin_like, f"%{type}%"]
                )
            filtered_reports = dictfetchall(cursor)
    else:
        with connection.cursor() as cursor:
            if (type == "%"):
                cursor.execute(
                    f'''
                    SELECT DISTINCT c.* FROM company_company c
                        LEFT JOIN company_company_type ct ON c.tin = ct.company_id
                        LEFT JOIN company_companytype t ON ct.companytype_id = t.id
                        JOIN company_companyunit u ON c.tin = u.company
                        JOIN receipt_receipt r ON u.id = r.companyUnit
                        WHERE LOWER(c.name) LIKE LOWER(%s)
                        AND CAST(c.tin AS CHAR) LIKE %s
                        AND r.user = %s
                        ORDER BY {safe_order_column} {safe_order_direction}
                    ''',
                    [name_like, tin_like, user.id]
                )
            else:
                cursor.execute(
                    f'''
                    SELECT DISTINCT c.* FROM company_company c
                        LEFT JOIN company_company_type ct ON c.tin = ct.company_id
                        LEFT JOIN company_companytype t ON ct.companytype_id = t.id
                        JOIN company_companyunit u ON c.tin = u.company
                        JOIN receipt_receipt r ON u.id = r.companyUnit
                        WHERE LOWER(c.name) LIKE LOWER(%s)
                        AND CAST(c.tin AS CHAR) LIKE %s
                        AND LOWER(t.name) LIKE LOWER(%s)
                        AND r.user = %s
                        ORDER BY {safe_order_column} {safe_order_direction}
                    ''',
                    [name_like, tin_like, f"%{type}%", user.id]
                )
            filtered_reports = dictfetchall(cursor)
    return filtered_reports

def filter_users(id, username, email, orderBy, ascendingOrder):
    allowed_order_columns = {
        "id": "id",
        "username": "username",
        "email": "email",
    }
    safe_order_column = _sanitize_order_column(orderBy, allowed_order_columns, "id")
    safe_order_direction = _sanitize_order_direction(ascendingOrder)

    with connection.cursor() as cursor:
        #* Eksplicitne kolone: heš lozinke i ostala interna polja ne smeju u odgovor
        cursor.execute(
            f'''
            SELECT id, username, email, role, date_joined, is_active FROM account_user
                WHERE CAST(id AS CHAR) LIKE %s
                AND username LIKE %s
                AND email LIKE %s
                AND role = %s
                ORDER BY {safe_order_column} {safe_order_direction}
            ''',
            [f"%{id}%", f"%{username}%", f"%{email}%", "REGULAR"]
        )
        filtered_users = dictfetchall(cursor)
    return filtered_users



# ==========================================================
#                   PLOT RELATED FUNCTIONS
# ==========================================================

def get_receipts_hours_info(receipts_by_hour, money_spent_by_hour):
    hours = ["00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00"]
    counts = []
    spent = []
    
    for rec_info, spent_info in zip(receipts_by_hour, money_spent_by_hour):
        counts.append(rec_info["count"])
        spent.append(spent_info["spent"])
    
    return hours, counts, spent

def get_receipts_weekdays_info(receipts_by_weekday, money_spent_by_weekday):
    weekdays = ["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"]
    counts = []
    spent = []
    
    for rec_info, spent_info in zip(receipts_by_weekday, money_spent_by_weekday):
        counts.append(rec_info["count"])
        spent.append(spent_info["spent"])
    
    return weekdays, counts, spent

def get_receipts_months_info(receipts_by_month, money_spent_by_month):
    months = ["Jan", "Feb", "Mar", "Apr", "Maj", "Jun", "Jul", "Avg", "Sep", "Okt", "Nov", "Dec"]
    counts = []
    spent = []
    
    for rec_info, spent_info in zip(receipts_by_month, money_spent_by_month):
        counts.append(rec_info["count"])
        spent.append(spent_info["spent"])
    
    return months, counts, spent

def get_objects_info(obj_list, lab, val):
    labels = []
    values = []
    
    for obj in obj_list:
        labels.append(obj[lab])
        #* matplotlib pie ne prihvata Decimal (SUM iz baze), već int/float
        values.append(float(obj[val]))
        
    return labels, values

def get_most_valuable_items_info(most_valuable_items):
    labels = []
    values = []
    
    for item in most_valuable_items:
        labels.append(item["name"]) if len(item["name"]) <= 30 else labels.append(f'{item["name"][:27]}...')
        values.append(item["price"])
        
    return labels, values

def format_chart_val(number):
    num_to_str = str(round(int(number)))
    if len(num_to_str) == 4:
        value = f"{num_to_str[0]}.{num_to_str[0]}k"
        return value
    if len(num_to_str) == 5:
        value = f"{num_to_str[:2]}.{num_to_str[2]}k"
        return value
    if len(num_to_str) == 6:
        value = f"{num_to_str[:3]}k"
        return value
    if len(num_to_str) == 7:
        value = f"{num_to_str[0]}.{num_to_str[1]}M"
        return value
    if len(num_to_str) == 8:
        value = f"{num_to_str[:2]}.{num_to_str[2]}M"
        return value
    if len(num_to_str) == 9:
        value = f"{num_to_str[:3]}M"
        return value
    return number