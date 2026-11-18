<?php
// Tracking Item Model

class TrackingItem {
    private $pdo;
    
    public function __construct($pdo) {
        $this->pdo = $pdo;
    }
    
    /**
     * Get all items with optional filtering
     */
    public function getAll($status = null, $priority = null, $limit = 50, $offset = 0) {
        $query = 'SELECT * FROM tracking_items WHERE 1=1';
        $params = [];
        
        if ($status) {
            $query .= ' AND status = ?';
            $params[] = $status;
        }
        
        if ($priority) {
            $query .= ' AND priority = ?';
            $params[] = $priority;
        }
        
        $query .= ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
        $params[] = $limit;
        $params[] = $offset;
        
        $stmt = $this->pdo->prepare($query);
        $stmt->execute($params);
        
        return $stmt->fetchAll();
    }
    
    /**
     * Get single item by ID
     */
    public function getById($id) {
        $stmt = $this->pdo->prepare('SELECT * FROM tracking_items WHERE id = ?');
        $stmt->execute([$id]);
        
        return $stmt->fetch();
    }
    
    /**
     * Create new item
     */
    public function create($title, $description = null, $status = 'pending', $priority = 'medium') {
        $stmt = $this->pdo->prepare(
            'INSERT INTO tracking_items (title, description, status, priority) 
             VALUES (?, ?, ?, ?) RETURNING *'
        );
        
        $stmt->execute([$title, $description, $status, $priority]);
        
        return $stmt->fetch();
    }
    
    /**
     * Update item
     */
    public function update($id, $data) {
        $fields = [];
        $params = [];
        
        $allowed_fields = ['title', 'description', 'status', 'priority'];
        
        foreach ($allowed_fields as $field) {
            if (isset($data[$field])) {
                $fields[] = "$field = ?";
                $params[] = $data[$field];
            }
        }
        
        if (empty($fields)) {
            return null;
        }
        
        $fields[] = "updated_at = CURRENT_TIMESTAMP";
        $params[] = $id;
        
        $query = 'UPDATE tracking_items SET ' . implode(', ', $fields) . ' WHERE id = ? RETURNING *';
        $stmt = $this->pdo->prepare($query);
        $stmt->execute($params);
        
        return $stmt->fetch();
    }
    
    /**
     * Delete item
     */
    public function delete($id) {
        $stmt = $this->pdo->prepare('DELETE FROM tracking_items WHERE id = ?');
        return $stmt->execute([$id]);
    }
    
    /**
     * Get statistics
     */
    public function getStats() {
        return [
            'total' => $this->getTotalCount(),
            'by_status' => $this->getCountByStatus(),
            'by_priority' => $this->getCountByPriority()
        ];
    }
    
    private function getTotalCount() {
        $stmt = $this->pdo->query('SELECT COUNT(*) as count FROM tracking_items');
        return $stmt->fetch();
    }
    
    private function getCountByStatus() {
        $stmt = $this->pdo->query('SELECT status, COUNT(*) as count FROM tracking_items GROUP BY status ORDER BY status');
        return $stmt->fetchAll();
    }
    
    private function getCountByPriority() {
        $stmt = $this->pdo->query('SELECT priority, COUNT(*) as count FROM tracking_items GROUP BY priority ORDER BY priority');
        return $stmt->fetchAll();
    }
}
