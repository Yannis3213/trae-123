package main

import (
	"log"
	"settlement-system/models"
	"settlement-system/routes"
	"settlement-system/utils"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
)

func main() {
	app := fiber.New(fiber.Config{
		AppName: "社区团购平台-月底集中处理团长结算单系统",
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins: "http://localhost:3105",
		AllowHeaders: "Origin, Content-Type, Accept, X-Role, X-User-Id, X-User-Name",
		AllowMethods: "GET,POST,PUT,DELETE,OPTIONS",
	}))

	utils.InitDB()
	models.Migrate(utils.DB)

	routes.SetupRoutes(app)

	log.Println("后端服务启动于端口 8105")
	log.Fatal(app.Listen(":8105"))
}
