package database

import (
	"log"
	"time"

	"freight-backend/models"

	"golang.org/x/crypto/bcrypt"
)

func seedInitialData() error {
	if err := seedUsers(); err != nil {
		return err
	}
	if err := seedOrders(); err != nil {
		return err
	}
	return nil
}

func hashPassword(pwd string) string {
	h, _ := bcrypt.GenerateFromPassword([]byte(pwd), bcrypt.DefaultCost)
	return string(h)
}

func seedUsers() error {
	var count int64
	DB.Model(&models.User{}).Count(&count)
	if count > 0 {
		return nil
	}

	users := []models.User{
		{
			Username:   "kefu01",
			Password:   hashPassword("kefu123"),
			RealName:   "李晓芳",
			Role:       models.RoleCustomerService,
			Department: "客户服务部",
			Phone:      "13800000001",
			IsActive:   true,
		},
		{
			Username:   "diaodu01",
			Password:   hashPassword("diaodu123"),
			RealName:   "王志强",
			Role:       models.RoleDispatcher,
			Department: "调度中心",
			Phone:      "13800000002",
			IsActive:   true,
		},
		{
			Username:   "yunying01",
			Password:   hashPassword("yunying123"),
			RealName:   "张红梅",
			Role:       models.RoleOperationsMgr,
			Department: "运营管理部",
			Phone:      "13800000003",
			IsActive:   true,
		},
	}

	for _, u := range users {
		if err := DB.Create(&u).Error; err != nil {
			log.Printf("[Seed] Warning: create user %s failed: %v", u.Username, err)
		}
	}
	log.Println("[Seed] Demo users created successfully")
	return nil
}

func seedOrders() error {
	var count int64
	DB.Model(&models.ShippingOrder{}).Count(&count)
	if count > 0 {
		return nil
	}

	orders := []models.ShippingOrder{
		{
			OrderNo:          "TR202406150001",
			Version:          1,
			CurrentStatus:    models.StatusDraft,
			CurrentHandler:   "kefu01",
			AuditRemark:      "",
			IsSupplement:     false,
			OrderDate:        "2024-06-15",
			CustomerName:     "上海鑫源电子科技有限公司",
			CustomerContact:  "赵经理",
			CustomerPhone:    "13912345678",
			GoodsName:        "集成电路芯片",
			GoodsWeight:      "500kg",
			GoodsVolume:      "2.5m³",
			GoodsQuantity:    100,
			ShipFrom:         "上海市浦东新区张江高科技园区祖冲之路100号",
			ShipTo:           "深圳市南山区科技园南区高新南一道9号",
			PlanShipDate:     "2024-06-16",
			PlanArriveDate:   "2024-06-18",
			FreightFee:       "￥3,800.00",
			PaymentMethod:    "月结",
			DelegateRemark:   "贵重货物，需恒温运输，客户要求送货上门并签收",
			CreatedBy:        "kefu01",
			CreatedByName:    "李晓芳",
			CreatedAt:        time.Now().AddDate(0, 0, -5),
			UpdatedAt:        time.Now().AddDate(0, 0, -5),
		},
		{
			OrderNo:          "TR202406140002",
			Version:          2,
			CurrentStatus:    models.StatusPending,
			CurrentHandler:   "diaodu01",
			AuditRemark:      "车辆调度信息已录入，待运营经理复核",
			IsSupplement:     false,
			OrderDate:        "2024-06-14",
			CustomerName:     "杭州绿源食品有限公司",
			CustomerContact:  "陈主管",
			CustomerPhone:    "13787654321",
			GoodsName:        "速冻水饺/汤圆（冷链）",
			GoodsWeight:      "3,200kg",
			GoodsVolume:      "12.0m³",
			GoodsQuantity:    480,
			ShipFrom:         "杭州市余杭区仁和街道临港路88号冷库",
			ShipTo:           "南京市江宁区禄口街道华商路1号冷链仓",
			PlanShipDate:     "2024-06-15",
			PlanArriveDate:   "2024-06-16",
			FreightFee:       "￥5,600.00",
			PaymentMethod:    "货到付款",
			DelegateRemark:   "冷链运输，全程温度控制在-18℃以下，需提供温度记录",
			VehiclePlate:     "沪A·88K72",
			DriverName:       "刘建国",
			DriverPhone:      "13601681234",
			VehicleType:      "冷藏车（9.6米）",
			LoadWeight:       "3,180kg",
			DispatchDate:     "2024-06-15",
			DispatchRemark:   "冷藏车预冷至-20℃，装货时实时监控温度记录",
			ActualShipDate:   "2024-06-15",
			CreatedBy:        "kefu01",
			CreatedByName:    "李晓芳",
			CreatedAt:        time.Now().AddDate(0, 0, -8),
			UpdatedAt:        time.Now().AddDate(0, 0, -3),
		},
		{
			OrderNo:          "TR202406100003",
			Version:          3,
			CurrentStatus:    models.StatusArchived,
			CurrentHandler:   "yunying01",
			AuditRemark:      "运营经理已复核归档，回单完整，温度记录齐全",
			IsSupplement:     false,
			OrderDate:        "2024-06-10",
			CustomerName:     "苏州恒达机械制造有限公司",
			CustomerContact:  "周厂长",
			CustomerPhone:    "13805129876",
			GoodsName:        "精密机床（含配件）",
			GoodsWeight:      "8,500kg",
			GoodsVolume:      "28.0m³",
			GoodsQuantity:    2,
			ShipFrom:         "苏州市工业园区星湖街218号现代工业坊",
			ShipTo:           "重庆市渝北区空港大道998号长安工业园",
			PlanShipDate:     "2024-06-11",
			PlanArriveDate:   "2024-06-14",
			FreightFee:       "￥12,800.00",
			PaymentMethod:    "月结",
			DelegateRemark:   "精密设备，需防震运输，购买全额保险，客户要求现场开箱验收",
			VehiclePlate:     "苏E·M6691",
			DriverName:       "孙德胜",
			DriverPhone:      "13706105566",
			VehicleType:      "平板运输车（13米）",
			LoadWeight:       "8,460kg",
			DispatchDate:     "2024-06-11",
			DispatchRemark:   "使用枕木固定，减震垫铺设，已办理货物运输保险",
			ActualShipDate:   "2024-06-11",
			ActualArriveDate: "2024-06-13",
			SignDate:         "2024-06-13",
			SignPerson:       "吴工（甲方现场负责人）",
			SignPhone:        "13983110099",
			SignStatus:       "完好签收",
			SignRemark:       "现场开箱验收，设备完好无损，配件齐全，客户非常满意",
			ReceiptNo:        "HD20240613-001",
			ReceiptStatus:    "回单已回收",
			CreatedBy:        "kefu01",
			CreatedByName:    "李晓芳",
			CreatedAt:        time.Now().AddDate(0, 0, -15),
			UpdatedAt:        time.Now().AddDate(0, 0, -10),
		},
		{
			OrderNo:          "TR202406120004",
			Version:          2,
			CurrentStatus:    models.StatusPending,
			CurrentHandler:   "diaodu01",
			AuditRemark:      "客服补录了客户联系方式变更，调度待核对车辆信息",
			IsSupplement:     false,
			OrderDate:        "2024-06-12",
			CustomerName:     "宁波海联五金制品有限公司",
			CustomerContact:  "林经理（新）",
			CustomerPhone:    "13906678899",
			GoodsName:        "不锈钢紧固件",
			GoodsWeight:      "1,800kg",
			GoodsVolume:      "6.5m³",
			GoodsQuantity:    240,
			ShipFrom:         "宁波市镇海区蛟川街道金诚路225号",
			ShipTo:           "青岛市黄岛区前湾港路68号保税仓库",
			PlanShipDate:     "2024-06-13",
			PlanArriveDate:   "2024-06-15",
			FreightFee:       "￥4,200.00",
			PaymentMethod:    "月结",
			DelegateRemark:   "集装箱整箱，需安排进仓并协助报关",
			VehiclePlate:     "浙B·72H19",
			DriverName:       "钱卫东",
			DriverPhone:      "13805881122",
			VehicleType:      "厢式货车（6.8米）",
			LoadWeight:       "1,780kg",
			DispatchDate:     "2024-06-13",
			DispatchRemark:   "安排6.8米厢车，需预留报关文件袋",
			CreatedBy:        "kefu01",
			CreatedByName:    "李晓芳",
			CreatedAt:        time.Now().AddDate(0, 0, -10),
			UpdatedAt:        time.Now().AddDate(0, 0, -4),
		},
		{
			OrderNo:          "TR202406080005",
			Version:          2,
			CurrentStatus:    models.StatusArchived,
			CurrentHandler:   "yunying01",
			AuditRemark:      "运营经理归档，补录信息已核对，运输全程正常",
			IsSupplement:     false,
			OrderDate:        "2024-06-08",
			CustomerName:     "无锡瑞丰纺织有限公司",
			CustomerContact:  "郑主任",
			CustomerPhone:    "13706182468",
			GoodsName:        "纯棉坯布",
			GoodsWeight:      "2,400kg",
			GoodsVolume:      "15.0m³",
			GoodsQuantity:    120,
			ShipFrom:         "无锡市锡山区东北塘镇石新路168号",
			ShipTo:           "广州市白云区石井街石沙路86号布匹市场",
			PlanShipDate:     "2024-06-09",
			PlanArriveDate:   "2024-06-12",
			FreightFee:       "￥6,500.00",
			PaymentMethod:    "月结",
			DelegateRemark:   "防潮运输，客户要求送货上楼",
			VehiclePlate:     "苏B·L2236",
			DriverName:       "马海涛",
			DriverPhone:      "13906173344",
			VehicleType:      "高栏车（9.6米）",
			LoadWeight:       "2,380kg",
			DispatchDate:     "2024-06-09",
			DispatchRemark:   "加盖雨布两层，注意防潮",
			ActualShipDate:   "2024-06-09",
			ActualArriveDate: "2024-06-11",
			SignDate:         "2024-06-11",
			SignPerson:       "何老板（收货方）",
			SignPhone:        "13802788800",
			SignStatus:       "完好签收",
			SignRemark:       "货物完好，已送三楼仓库，客户满意",
			ReceiptNo:        "RF20240611-007",
			ReceiptStatus:    "回单已回收",
			CreatedBy:        "kefu01",
			CreatedByName:    "李晓芳",
			CreatedAt:        time.Now().AddDate(0, 0, -18),
			UpdatedAt:        time.Now().AddDate(0, 0, -12),
		},
	}

	for i := range orders {
		if err := DB.Create(&orders[i]).Error; err != nil {
			log.Printf("[Seed] Warning: create order %s failed: %v", orders[i].OrderNo, err)
			continue
		}
		seedAuditForOrder(&orders[i])
	}

	seedSupplementForOrder4()
	log.Println("[Seed] Demo orders created successfully")
	return nil
}

func seedAuditForOrder(order *models.ShippingOrder) {
	logs := []models.AuditLog{}

	if order.CurrentStatus == models.StatusDraft {
		logs = append(logs, models.AuditLog{
			OrderID:      order.ID,
			OrderNo:      order.OrderNo,
			OperatorID:   1,
			OperatorName: "李晓芳",
			OperatorRole: models.RoleCustomerService,
			Action:       "创建运输订单",
			PrevStatus:   "",
			CurrStatus:   models.StatusDraft,
			PrevHandler:  "",
			CurrHandler:  "kefu01",
			PrevVersion:  0,
			CurrVersion:  1,
			AuditRemark:  "客服专员录入运输委托信息",
			Timestamp:    order.CreatedAt,
		})
	} else if order.CurrentStatus == models.StatusPending {
		logs = append(logs,
			models.AuditLog{
				OrderID:      order.ID,
				OrderNo:      order.OrderNo,
				OperatorID:   1,
				OperatorName: "李晓芳",
				OperatorRole: models.RoleCustomerService,
				Action:       "创建运输订单",
				PrevStatus:   "",
				CurrStatus:   models.StatusDraft,
				PrevHandler:  "",
				CurrHandler:  "kefu01",
				PrevVersion:  0,
				CurrVersion:  1,
				AuditRemark:  "客服专员录入运输委托信息",
				Timestamp:    order.CreatedAt,
			},
			models.AuditLog{
				OrderID:      order.ID,
				OrderNo:      order.OrderNo,
				OperatorID:   2,
				OperatorName: "王志强",
				OperatorRole: models.RoleDispatcher,
				Action:       "调度核对-提交复核",
				PrevStatus:   models.StatusDraft,
				CurrStatus:   models.StatusPending,
				PrevHandler:  "kefu01",
				CurrHandler:  "diaodu01",
				PrevVersion:  1,
				CurrVersion:  2,
				AuditRemark:  "调度主管核对车辆调度信息，提交运营经理复核",
				Timestamp:    order.UpdatedAt,
			},
		)
	} else if order.CurrentStatus == models.StatusArchived {
		logs = append(logs,
			models.AuditLog{
				OrderID:      order.ID,
				OrderNo:      order.OrderNo,
				OperatorID:   1,
				OperatorName: "李晓芳",
				OperatorRole: models.RoleCustomerService,
				Action:       "创建运输订单",
				PrevStatus:   "",
				CurrStatus:   models.StatusDraft,
				PrevHandler:  "",
				CurrHandler:  "kefu01",
				PrevVersion:  0,
				CurrVersion:  1,
				AuditRemark:  "客服专员录入运输委托信息",
				Timestamp:    order.CreatedAt,
			},
			models.AuditLog{
				OrderID:      order.ID,
				OrderNo:      order.OrderNo,
				OperatorID:   2,
				OperatorName: "王志强",
				OperatorRole: models.RoleDispatcher,
				Action:       "调度核对-提交复核",
				PrevStatus:   models.StatusDraft,
				CurrStatus:   models.StatusPending,
				PrevHandler:  "kefu01",
				CurrHandler:  "diaodu01",
				PrevVersion:  1,
				CurrVersion:  2,
				AuditRemark:  "调度主管核对车辆调度与签收回单信息，提交复核",
				Timestamp:    order.UpdatedAt.AddDate(0, 0, 2),
			},
			models.AuditLog{
				OrderID:      order.ID,
				OrderNo:      order.OrderNo,
				OperatorID:   3,
				OperatorName: "张红梅",
				OperatorRole: models.RoleOperationsMgr,
				Action:       "运营确认-归档",
				PrevStatus:   models.StatusPending,
				CurrStatus:   models.StatusArchived,
				PrevHandler:  "diaodu01",
				CurrHandler:  "yunying01",
				PrevVersion:  2,
				CurrVersion:  3,
				AuditRemark:  "运营经理复核所有信息无误，确认归档",
				Timestamp:    order.UpdatedAt,
			},
		)
	}

	for _, l := range logs {
		DB.Create(&l)
	}
}

func seedSupplementForOrder4() {
	var order4 models.ShippingOrder
	if err := DB.Where("order_no = ?", "TR202406120004").First(&order4).Error; err != nil {
		return
	}

	supplement := models.ShippingOrder{
		OrderNo:          "TR202406120004-SUP01",
		Version:          1,
		CurrentStatus:    order4.CurrentStatus,
		CurrentHandler:   order4.CurrentHandler,
		AuditRemark:      "客服补录：原客户联系人更换，电话号码更新",
		IsSupplement:     true,
		OriginalOrderID:  &order4.ID,
		OrderDate:        order4.OrderDate,
		CustomerName:     order4.CustomerName,
		CustomerContact:  "林经理（新）",
		CustomerPhone:    "13906678899",
		GoodsName:        order4.GoodsName,
		GoodsWeight:      order4.GoodsWeight,
		GoodsVolume:      order4.GoodsVolume,
		GoodsQuantity:    order4.GoodsQuantity,
		ShipFrom:         order4.ShipFrom,
		ShipTo:           order4.ShipTo,
		PlanShipDate:     order4.PlanShipDate,
		PlanArriveDate:   order4.PlanArriveDate,
		FreightFee:       order4.FreightFee,
		PaymentMethod:    order4.PaymentMethod,
		DelegateRemark:   "客户联系人变更，原黄先生已离职，由林经理接替",
		VehiclePlate:     order4.VehiclePlate,
		DriverName:       order4.DriverName,
		DriverPhone:      order4.DriverPhone,
		VehicleType:      order4.VehicleType,
		LoadWeight:       order4.LoadWeight,
		DispatchDate:     order4.DispatchDate,
		DispatchRemark:   order4.DispatchRemark,
		CreatedBy:        "kefu01",
		CreatedByName:    "李晓芳",
		CreatedAt:        order4.CreatedAt.AddDate(0, 0, 2),
		UpdatedAt:        order4.CreatedAt.AddDate(0, 0, 2),
	}

	if err := DB.Create(&supplement).Error; err != nil {
		log.Printf("[Seed] Warning: create supplement for %s failed: %v", order4.OrderNo, err)
		return
	}

	supplementAudit := models.AuditLog{
		OrderID:      order4.ID,
		OrderNo:      order4.OrderNo,
		OperatorID:   1,
		OperatorName: "李晓芳",
		OperatorRole: models.RoleCustomerService,
		Action:       "客服补录信息",
		PrevStatus:   models.StatusPending,
		CurrStatus:   models.StatusPending,
		PrevHandler:  "diaodu01",
		CurrHandler:  "diaodu01",
		PrevVersion:  2,
		CurrVersion:  2,
		AuditRemark:  "客户联系人更换，补录新的联系信息，不覆盖原记录",
		Timestamp:    supplement.CreatedAt,
	}
	DB.Create(&supplementAudit)
}
