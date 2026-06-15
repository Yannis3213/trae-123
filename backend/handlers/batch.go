package handlers

import (
	"net/http"

	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func BatchProcess(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)

	var req models.BatchProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if len(req.Items) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "批处理列表不能为空"})
	}

	results := []models.BatchProcessResult{}
	for _, item := range req.Items {
		result := processSingleApplication(item.ApplicationID, claims, item)
		results = append(results, result)
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"results": results,
		"total":   len(results),
		"success": countSuccess(results),
		"failed":  len(results) - countSuccess(results),
	})
}

func countSuccess(results []models.BatchProcessResult) int {
	cnt := 0
	for _, r := range results {
		if r.Success {
			cnt++
		}
	}
	return cnt
}
